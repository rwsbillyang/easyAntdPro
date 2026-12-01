import { dispatchCacheRefresh, type CacheRefreshPayload, type BaseRecord } from '@rwsbillyang/usecache';

export type EasyListAction = 'add' | 'edit' | 'del' | 'addOrEdit';

export interface EasyListChangeEvent extends CacheRefreshPayload {
  action: EasyListAction
  listApi?: string
}

export interface UpdateTreeNodeParams {
  e: any
  posPath: (string | number)[]
  updateRelation: (parent: any, e: any, parents: any[]) => void
  idKey: string
  childrenFieldName: string
  debug: boolean
}

/** Notify cached lists through the generic usecache refresh signal. */
export function dispatchEasyListChange<T extends BaseRecord>(params: {
  action: EasyListAction
  listApi?: string
  cacheKey?: string
  idKey?: keyof T
  record?: T
  id?: string | number
}): void {
  dispatchCacheRefresh(params.listApi ?? '', {
    action: params.action,
    cacheKey: params.cacheKey,
    idKey: typeof params.idKey === 'string' || typeof params.idKey === 'number' ? params.idKey : undefined,
    record: params.record,
    id: params.id,
  } as EasyListChangeEvent);
}
