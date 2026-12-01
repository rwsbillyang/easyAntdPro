import { useCallback, useEffect, useMemo, useRef, type Dispatch, type SetStateAction } from 'react';
import useBus, { type EventAction } from 'use-bus';

import {
  Cache,
  CacheStorage,
  TreeCache,
  useCacheList,
  useCacheRefresh,
  type BasePageQuery,
  type BaseRecord,
  type CacheRefreshPayload,
} from '@rwsbillyang/usecache';

import { EasyProConfig } from './EasyProConfig';
import type { UpdateTreeNodeParams } from './EasyListEvents';

export interface UseEasyListOptions<T extends BaseRecord, Q extends BasePageQuery = BasePageQuery> {
  listApi: string
  cacheKey?: string
  initialQuery?: Q
  idKey?: keyof T
  needLoadMore?: boolean
  listTransform?: (list: T[], args?: any) => T[]
  listTransformArgs?: any
  lastIdFunc?: (item: T) => string
  autoRefresh?: boolean
}

export interface UseEasyListResult<T extends BaseRecord, Q extends BasePageQuery = BasePageQuery> {
  list: T[]
  dataSource: T[]
  isLoading: boolean
  loading: boolean
  isError: boolean
  errMsg?: string
  loadMoreState: boolean
  refreshCount: number
  currentQueryRef: { current: Q | undefined }
  setQuery: (query?: Q) => void
  resetPagination: () => void
  loadMore: () => void
  refreshFromCache: () => void
  reloadFromRemote: () => void
  setList: Dispatch<SetStateAction<T[]>>
  setUseCache: (useLocalCache: boolean) => void
  setIsLoadMore: (toLoadMore: boolean) => void
}

/**
 * Reusable cached-list state for any list UI.
 *
 * It wraps useCacheList and centralizes the cache/event refresh behaviour that
 * used to live inside EasyProTable: cacheUpdate-*, refreshList-*,
 * loadChildrenDone-* and the typed easyListChange-* event.
 */
export function useEasyList<T extends BaseRecord, Q extends BasePageQuery = BasePageQuery>(
  options: UseEasyListOptions<T, Q>,
): UseEasyListResult<T, Q> {
  const {
    listApi,
    cacheKey,
    initialQuery,
    idKey,
    needLoadMore = true,
    listTransform,
    listTransformArgs,
    lastIdFunc,
    autoRefresh = true,
  } = options;

  const {
    list,
    isLoading,
    isError,
    errMsg,
    loadMoreState,
    refreshCount,
    setList,
    setRefresh,
    setUseCache,
    setIsLoadMore,
    setQuery: setRawQuery,
  } = useCacheList<T, Q>(listApi, cacheKey, initialQuery, needLoadMore);

  const currentQueryRef = useRef<Q | undefined>(initialQuery ? { ...initialQuery } as Q : undefined);
  const refreshSignalHandledRef = useRef(false);

  const setQuery = useCallback((query?: Q) => {
    currentQueryRef.current = query ? { ...query } as Q : undefined;
    setRawQuery(query);
  }, [setRawQuery]);

  // useCacheList needs setQuery to build wholeUrl. Initialize it here so every
  // consumer gets a working list, not only EasyProTable (which used to do this).
  const querySignature = JSON.stringify(initialQuery ?? {});
  const initializedQueryRef = useRef<string | undefined>(undefined);
  useEffect(() => {
    const signature = listApi + '|' + querySignature;
    if (initializedQueryRef.current === signature) return;
    initializedQueryRef.current = signature;
    setQuery(initialQuery);
  }, [initialQuery, listApi, querySignature, setQuery]);

  const refreshFromCache = useCallback(() => {
    setUseCache(true);
    setRefresh();
  }, [setRefresh, setUseCache]);

  const reloadFromRemote = useCallback(() => {
    setUseCache(false);
    setQuery({ ...(currentQueryRef.current ?? {}) } as Q);
    setRefresh();
  }, [setQuery, setRefresh, setUseCache]);

  const resetPagination = useCallback(() => {
    const currentQuery = currentQueryRef.current;
    if (!currentQuery?.pagination) return;

    setIsLoadMore(false);
    const pagination = { ...currentQuery.pagination };
    if (pagination.current) {
      pagination.current = 1;
      pagination.lastId = undefined;
    } else {
      pagination.lastId = undefined;
    }
    currentQueryRef.current = { ...currentQuery, pagination };
  }, [setIsLoadMore]);

  const dataSource = useMemo(
    () => listTransform ? listTransform(list, listTransformArgs) : list,
    [list, listTransform, listTransformArgs],
  );

  const loadMore = useCallback(() => {
    setUseCache(false);
    setIsLoadMore(true);

    const currentQuery = currentQueryRef.current;
    let pagination = currentQuery?.pagination ? { ...currentQuery.pagination } : undefined;

    if (pagination?.current) {
      pagination.current += 1;
      pagination.lastId = undefined;
    } else {
      const lastItem = list[list.length - 1];
      if (!lastItem) return;
      const lastValue = lastIdFunc
        ? lastIdFunc(lastItem)
        : String((lastItem as any)[pagination?.sKey || (idKey as string) || '_id']);
      if (pagination) {
        pagination.lastId = lastValue;
      } else {
        pagination = { lastId: lastValue };
      }
    }

    const nextQuery = { ...(currentQuery ?? {}), pagination } as Q;
    currentQueryRef.current = nextQuery;
    setQuery(nextQuery);
  }, [idKey, lastIdFunc, list, setIsLoadMore, setQuery, setUseCache]);

  // Generic usecache signal dispatched by saveOne/delOne. If another list uses
  // a different cacheKey for the same listApi, its cached result cannot be
  // patched locally, so force a remote reload instead.
  useCacheRefresh(listApi, (payload: CacheRefreshPayload) => {
    if (!autoRefresh) return;
    refreshSignalHandledRef.current = true;
    setTimeout(() => { refreshSignalHandledRef.current = false; }, 0);

    if (!cacheKey) return; // no-cache lists are updated by refreshList-* events

    if (EasyProConfig.EnableLog) {
      console.log('recv cacheRefresh, payload.cacheKey=' + payload.cacheKey + ', own cacheKey=' + cacheKey);
    }
    if (payload.cacheKey === cacheKey) refreshFromCache();
    else reloadFromRemote();
  });

  // Legacy event kept for compatibility with apps that dispatch it themselves.
  useBus('cacheUpdate-' + listApi, () => {
    if (refreshSignalHandledRef.current) return;
    if (autoRefresh && cacheKey) {
      if (EasyProConfig.EnableLog) console.log('recv cacheUpdate notify, refresh=' + refreshCount);
      refreshFromCache();
    }
  }, [autoRefresh, cacheKey, listApi, refreshCount, refreshFromCache]);

  useBus('loadChildrenDone-' + listApi, () => {
    if (cacheKey) CacheStorage.saveObject(cacheKey, list);
    setList([...list]);
  }, [cacheKey, list, setList]);

  useBus(
    (e: EventAction) => {
      if (!autoRefresh) return false;
      if (e.type.indexOf('refreshList') < 0) return false;
      if (listApi && !e.type.endsWith('-' + listApi)) return false;
      return true;
    },
    (e: EventAction) => {
      const type = e.type.toLowerCase();
      const isTree = type.indexOf('tree') >= 0;
      const rowIdKey = (idKey as string) || 'id';
      let flag = false;

      if (isTree) {
        const p = e.payload as UpdateTreeNodeParams;
        if (type.indexOf('add') >= 0) {
          flag = TreeCache.onAddOneInTree(p.e, p.posPath, p.updateRelation, p.idKey, list, p.childrenFieldName);
        } else if (type.indexOf('edit') >= 0) {
          flag = TreeCache.onEditOneInTree(p.e, p.posPath, p.idKey, list, p.childrenFieldName);
        } else if (type.indexOf('del') >= 0) {
          flag = TreeCache.onDelOneInTree(p.e, p.posPath, p.updateRelation, p.idKey, list, p.childrenFieldName);
        } else {
          console.warn('not support EventAction.type=' + type);
        }
      } else {
        if (type.indexOf('addoredit') >= 0) {
          if (!Cache.onEditOneInList(e.e, rowIdKey as keyof T, list)) Cache.onAddOneInList(e.e, list);
          flag = true;
        } else if (type.indexOf('add') >= 0) {
          Cache.onAddOneInList(e.e, list);
          flag = true;
        } else if (type.indexOf('edit') >= 0) {
          flag = Cache.onEditOneInList(e.e, rowIdKey as keyof T, list);
        } else if (type.indexOf('delbyid') >= 0) {
          flag = Cache.onDelOneByIdInList(e.id, rowIdKey as keyof T, list);
        } else if (type.indexOf('del') >= 0) {
          flag = Cache.onDelOneInList(e.e, rowIdKey as keyof T, list);
        } else {
          console.warn('not support EventAction.type=' + type);
        }
      }
      if (flag) setList([...list]);
    },
    [autoRefresh, idKey, list, listApi, setList],
  );

  return {
    list,
    dataSource,
    isLoading,
    loading: isLoading,
    isError,
    errMsg,
    loadMoreState,
    refreshCount,
    currentQueryRef,
    setQuery,
    resetPagination,
    loadMore,
    refreshFromCache,
    reloadFromRemote,
    setList,
    setUseCache,
    setIsLoadMore,
  };
}
