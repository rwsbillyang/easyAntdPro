import { useCallback, useContext, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import { Button, Dropdown } from 'antd';
import { EllipsisOutlined, PlusOutlined } from '@ant-design/icons';
import { ProTable, type ProColumns, type ProTableProps } from '@ant-design/pro-components';
import { RouteContext, type RouteContextType } from '@ant-design/pro-components';
import { BetaSchemaForm, type ProFormInstance } from '@ant-design/pro-components';

import { Cache, type BasePageQuery, StorageType, CacheStorage, type BaseRecord, ArrayUtil } from '@rwsbillyang/usecache';
import { type EditProps, type EasyProTableProps } from './EasyProTableProps';
import { EasyProConfig } from './EasyProConfig';
import { LoadMore } from './LoadMore';
import { useEasyList } from './useEasyList';
import { saveOne, delOne } from './EasyProSave';

export type { UpdateTreeNodeParams } from './EasyListEvents';

//给currentQuery中的初始值设置到columns中去，以让searchForm有正确的初始值
//顺带添加一些actions操作
function applyInitalQuery<T extends BaseRecord, Q extends BasePageQuery = BasePageQuery, ValueType = 'text'>(actions: ProColumns<T, ValueType>, props: EasyProTableProps<T, Q, ValueType>, 
  columns?: ProColumns<T, ValueType>[], query?: Q) {
  //const supportEdit = props.editForm && typeof props.editForm === "function" && props.editForm()
  const {saveApi, delApi,  disableActions} = props

  //没有明确禁止，且有任意saveApi、delApi则添加actions
  if ((!disableActions && (saveApi || delApi)) && columns && columns.length > 0) {
    if (!ArrayUtil.contains(columns, actions, (e1, e2) => e1.title === e2.title)) {
      columns.push(actions)
    }
  }


  if (!query) return columns
  for (const item in query) {
    if (item) {
      const value = query[item]
      if (value === null || value === undefined || value === "") {

      } else {
        columns?.forEach((e) => {
          //https://stackoverflow.com/questions/57798016/how-to-ignore-type-instantiation-is-excessively-deep-and-possibly-infinite-ts
          //@ts-ignore
          const key = e.key || e.dataIndex
          if (key === item) {
            e.initialValue = value
          }
        })
      }
    }
  }

  return columns
}
/**
 * 1. 列表数据可被缓存（若指定cacheKey的话），下次将会自动从缓存加载
 * 2. 搜索表单中的值自动被缓存： 上次搜索后的搜索条件将存储于缓存中，搜索表单将显示上次搜索值，列表数据将与结果对应；
 * 3. 支持设置初始查询条件，需提供initialQuery属性
 * 4. 分页将优先使用 LoadMore方式
 * 5. form表单（搜索和编辑中）中select支持异步远程获取结果：支持EasyAsyncSelectProps属性转换成request函数
 * 6. 不需提供request、params、datasource等属性，取而代之的是需提供 listApi, 如需缓存需提供cacheKey、idKey等属性用于缓存
 * 7. 提供delApi将支持删除功能
 * 8. 支持自定义toolBarRender，若不提供，将默认有”新增“按钮（如果支持编辑的话）
 */
export const EasyProTable = <T extends BaseRecord, Q extends BasePageQuery = BasePageQuery, ValueType = 'text'>(props: EasyProTableProps<T, Q, ValueType> & Omit<ProTableProps<T, Q,  ValueType>, 'params' | 'request' | 'dataSource'>) => {

  //从缓存中加载上一次搜索条件，搜索form能实时更新展示出来
  const cachedQueryKey = (props.cacheKey || props.name) + "/cachedQuery"
  const cachedQueryStr = CacheStorage.getItem(cachedQueryKey, StorageType.OnlySessionStorage)
  const initialQuery = useMemo(
    () => (cachedQueryStr ? JSON.parse(cachedQueryStr) : props.initialQuery) as Q | undefined,
    [cachedQueryStr, props.initialQuery],
  )

  const {
    list, dataSource, isLoading, isError, errMsg, loadMoreState,
    currentQueryRef, setQuery, setUseCache, resetPagination, loadMore,
  } = useEasyList<T, Q>({
    listApi: props.listApi,
    cacheKey: props.cacheKey,
    initialQuery,
    idKey: props.idKey,
    needLoadMore: props.needLoadMore === false ? false : true,
    listTransform: props.listTransform,
    listTransformArgs: props.listTransformArgs,
    lastIdFunc: props.lastIdFunc,
  })

  const searchReset = useCallback(() => {
    Cache.evictCache(cachedQueryKey, StorageType.OnlySessionStorage)

    resetPagination()
    const q = { ...props.initialQuery } as Q
    if (EasyProConfig.EnableLog) console.log("after searchReset: " + JSON.stringify(q))
    setUseCache(false)
    setQuery(q)
  }, [cachedQueryKey, props.initialQuery, resetPagination, setQuery, setUseCache])

  const search = useCallback((params: Q) => {
    if (EasyProConfig.EnableLog) console.log("search: " + JSON.stringify(params))
    resetPagination()
    const q = { ...params, pagination: currentQueryRef.current?.pagination } as Q
    CacheStorage.saveObject(cachedQueryKey, q, StorageType.OnlySessionStorage)

    setUseCache(false)
    setQuery(q)
  }, [cachedQueryKey, currentQueryRef, resetPagination, setQuery, setUseCache])

  const formRef = useRef<ProFormInstance>(undefined)
  useEffect(() => {
    formRef?.current?.setFieldsValue(currentQueryRef.current)//设置为上一次缓存的搜索form值
  }, [currentQueryRef])


  //if (EasyProConfig.EnableLog) console.log("isLoading=" + isLoading + ", current.query=" + JSON.stringify(current.query)+ ", list=" + JSON.stringify(list))


  // title 是本组件自定义的弹窗标题，不能透传给 ProTable：antd Table 会把 title 当函数调用
  //const { title: customTitle, ...proTableProps } = props
  // RouteContext 提供 title 等信息（改用 useContext，便于在组件顶层使用 useMemo）
  const routeContext = useContext(RouteContext) as RouteContextType
  const formTitle = props.formTitle || routeContext?.title || props.name

  //操作列：仅依赖 props 与 title，使用 useMemo 避免每次渲染重建
  const actions = useMemo<ProColumns<T, ValueType>>(() => props.actions ? props.actions : {
    title: '操作',
    valueType: 'option',
    dataIndex: 'actions',
    render: (text, row) => {
      //不存在saveApi，或 disableEdit返回true，则没编辑按钮
      const editAction = (!props.saveApi || (props.disableEdit && props.disableEdit(row)))
        ? undefined
        : <EditorHub formTitle={formTitle} tableProps={props} style='Link' isAdd={false} record={row} columns={props.columns} key="edit" />

      //删除属于低频危险操作，折叠到“更多”下拉菜单中，点击后才展示
      const deleteAction = (!props.delApi || (props.disableDel && props.disableDel(row)))
        ? undefined
        : <Dropdown
            key="more"
            trigger={['click']}
            placement="bottomRight"
            menu={{
              items: [{
                key: 'delete',
                danger: true,
                label: '删除',
                onClick: () => delOne(row, props.idKey, props.delApi, props.listApi, props.cacheKey),
              }],
            }}
          >
            <Button type="text" size="small" icon={<EllipsisOutlined />} aria-label="更多操作" />
          </Dropdown>

      const extra = props.extraActions?.(row)
      const extraItems: ReactNode[] = Array.isArray(extra) ? extra : extra ? [extra] : []
      return [editAction, ...extraItems, deleteAction].filter((e) => !!e)
    }
  }, [props, formTitle])

  //列：克隆 props.columns 避免直接修改父级传入的数组，并用 useMemo 缓存，避免重复计算
  const columns = useMemo(() => applyInitalQuery(actions, props, props.columns ? [...props.columns] : undefined, props.initialQuery),
    [actions, props])

  return <div>
    <ProTable<T, Q, ValueType>
      {...props}
      options={props.options === false ? false : {
        density: true,
        setting: true,
        ...(props.options || {}),
        reload: false,
      }}
      loading={isLoading}
      columns={columns}
      formRef={formRef} // 赋值ref
      dataSource={dataSource}
      rowKey={props.rowKey || props.idKey || "_id"}
      pagination={props.pagination ? props.pagination : false}
      onReset={searchReset}
      onSubmit={search}
      toolBarRender={props.toolBarRender ? props.toolBarRender : ((props.disableAdd || !props.saveApi) ? undefined : () => [
        <EditorHub formTitle={formTitle} tableProps={props} style='Button' isAdd={true} record={props.initialValues} columns={props.columns} key="addOne" />
      ])}
      scroll={{ scrollToFirstRowOnChange: true }}
        //request?: ( params: U & {pageSize?: number; current?: number; keyword?: string;}, 
        //  sort: Record<string, SortOrder>, 
        //  filter: Record<string, (string | number)[] | null>) => Promise<Partial<RequestData<DataSource>>>;
        // request={(params, sort, filter) => {
        //   return fetchListCachely(props.listApi, params2Query(params, sort, filter), props.cacheKey)
        // }}
        />

        {props.needLoadMore !== false && list && list.length > 0 && <LoadMore
          loadMoreState={loadMoreState}
          isError={isError}
          errMsg={errMsg}
          loadMore={loadMore}
        />}
  </div>
}

/**
 * 根据editConfig判断是采用哪种editor，通常使用默认的ModalForm，不满足需求的话，可以进行链接跳转到自定义的编辑页面
 * @param style 按钮风格，使用普通链接还是按钮
 * @param isAdd 新增 or 编辑
 * @param record 编辑的对象记录，新增情况下也有可能有初始值
 * @param columns 列，即编辑的字段信息
 * @param editConfig 编辑配置：不提供则不进入编辑页面，若提供的是ProFormLayoutType（'ModalForm' | 'DrawerForm'），
 * 则按当前配置进入编辑页面；若提供的是函数并返回path路径，则跳转过去的路径，如"/admin/oa/edit", 
 * 若函数返回undefined则也没有编辑按钮。当用于新增时，初始数据不全，故函数参数用Partial 
 * @returns 
 */
function EditorHub<T extends BaseRecord, Q extends BasePageQuery, ValueType = 'text'>(props: EditProps<T, Q, ValueType>) {
  const navigate = useNavigate();
  if (!props.tableProps?.saveApi) return null


  const oldValue = props.isAdd ? props.tableProps.initialValues : props.record

  const transformBeforeEdit = props.tableProps.transformBeforeEdit
  const record = transformBeforeEdit ? transformBeforeEdit(oldValue) : oldValue//edit之前进行转换

  const editFormConfig = props.tableProps?.editForm || "ModalForm"
  if (typeof editFormConfig === "function") {
    const path = editFormConfig(oldValue)
    if (path) {
      if (path === 'ModalForm' || path === 'DrawerForm') {
        return <EasySchemaFormEditor<T, Q, ValueType> {...props} record={record} key="editOne" />
      } else {
        const { style, isAdd } = props
        const state = { record: record, isAdd }
        if (style === 'Button') {
          //if(EasyProConfig.EnableLog)console.log("prepare jump goto newOne")
          return <Button type="primary" onClick={() => { navigate(path, { state: state }) }} key="editLink">{isAdd ? '新增' : '修改'}</Button>
        } else {
          return <Link to={path} state={state} key="editLink">{isAdd ? '新增' : '修改'}</Link>
        }
      }
    }
    return null
  } else {
    return <EasySchemaFormEditor<T, Q, ValueType> {...props} record={record} key="editOne" />
  }

}



//'Form', 'ModalForm', 'DrawerForm', 'LightFilter', 'QueryFilter', 'StepsForm', 'StepForm', 'Embed',
export function EasySchemaFormEditor<T extends BaseRecord, Q extends BasePageQuery, ValueType = 'text'>(props: EditProps<T, Q, ValueType>) {
  // const { message } = App.useApp();
  const layout = props.tableProps.layoutType || 'ModalForm'
  const columns = props.tableProps.formColumns || (props.columns? (props.columns as any) : undefined)
  let formTitle = props.formTitle
  if (props.isAdd === true) {
    formTitle = '新增' + formTitle
  } else if (props.isAdd === false) {
    formTitle = '修改' + formTitle
  }
    
  return <BetaSchemaForm<T>
    title={formTitle}
    trigger={props.isAdd === true ? <Button type="primary"> <PlusOutlined />新增</Button> : <a>编辑</a>}
    layoutType={layout}
    initialValues={props.record}
    omitNil={false} //ProForm 会自动清空 null 和 undefined 的数数据，如果你约定了 nil 代表某种数据，可以设置为 false 关闭此功能
    columns={columns}
    onFinish={async (v) => {
      return saveOne(v,
        props.tableProps.idKey,
        props.isAdd ? props.tableProps.initialValues : props.record,
        props.tableProps.saveApi,
        props.tableProps.transformBeforeSave,
        undefined,
        props.isAdd,
        props.tableProps.listApi,
        props.tableProps.cacheKey
        )
    }}
    layout="horizontal"
    modalProps={{
      styles: {
        header: { paddingBottom: 12 },
        body: { paddingTop: 8 },
      },
    }}
  />

}

