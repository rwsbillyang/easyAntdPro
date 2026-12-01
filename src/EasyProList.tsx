import type { CSSProperties, ReactNode, UIEventHandler } from 'react';

import { Empty, Listy, Spin, type ListyProps } from 'antd';
import type { BasePageQuery, BaseRecord } from '@rwsbillyang/usecache';

import { LoadMore } from './LoadMore';
import { useEasyList, type UseEasyListOptions } from './useEasyList';

export interface EasyProListProps<T extends BaseRecord, Q extends BasePageQuery = BasePageQuery>
  extends UseEasyListOptions<T, Q> {
  itemRender: (item: T, index: number) => ReactNode
  rowKey?: keyof T | ((item: T) => string | number)
  emptyText?: ReactNode
  showLoadMore?: boolean
  virtual?: boolean
  height?: number
  sticky?: boolean
  classNames?: ListyProps<T>['classNames']
  styles?: ListyProps<T>['styles']
  onScroll?: UIEventHandler<HTMLElement>
  className?: string
  style?: CSSProperties
}

/** A cached Listy with customizable item UI, sharing the refresh engine with EasyProTable. */
export const EasyProList = <T extends BaseRecord, Q extends BasePageQuery = BasePageQuery>(
  props: EasyProListProps<T, Q>,
) => {
  const {
    itemRender,
    rowKey,
    emptyText,
    showLoadMore = true,
    virtual,
    height,
    sticky,
    classNames,
    styles,
    onScroll,
    className,
    style,
    idKey,
    needLoadMore,
    ...listOptions
  } = props;

  const { dataSource, isLoading, loadMoreState, isError, errMsg, loadMore } = useEasyList<T, Q>({
    ...listOptions,
    idKey,
    needLoadMore,
  });

  const resolvedRowKey = rowKey ?? idKey ?? ('id' as keyof T);

  return (
    <>
      <Spin spinning={isLoading}>
        {dataSource.length === 0 ? (
          <div className={className} style={style}>
            {emptyText ?? <Empty description="暂无数据" image={Empty.PRESENTED_IMAGE_SIMPLE} />}
          </div>
        ) : (
          <Listy<T>
            items={dataSource}
            rowKey={resolvedRowKey as any}
            itemRender={itemRender}
            virtual={virtual}
            height={height}
            sticky={sticky}
            classNames={classNames}
            styles={styles}
            onScroll={onScroll}
            className={className}
            style={style}
          />
        )}
      </Spin>
      {showLoadMore && needLoadMore !== false && (
        <LoadMore
          loadMoreState={loadMoreState}
          isError={isError}
          errMsg={errMsg}
          loadMore={loadMore}
        />
      )}
    </>
  );
};
