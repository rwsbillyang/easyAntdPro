import { type ReactNode } from "react";
import { type ProColumns } from "@ant-design/pro-components";
import { type ProFormColumnsType } from "@ant-design/pro-components";

import { type BasePageQuery, StorageType, type BaseRecord, cachedFetchPromise } from "@rwsbillyang/usecache";


/**
 * EasyProTable 需要使用的属性，对原有ProTableProps<DataSource, U, ValueType = 'text'>的新增
 * @param editForm: 若提供的是ProFormLayoutType('ModalForm' | 'DrawerForm' )，则按当前配置进入编辑页面；
 * 若提供的是函数并返回path路径，则跳转过去的路径，如"/admin/oa/edit", 若函数返回undefined则也没有编辑按钮。
 * 当用于新增时，初始数据不全，故函数参数用Partial 
 * @param saveApi: saveApi 保存api，后端需支持post方法
 * @param transformBeforeSave 提交保存前对提交的数据进行修改变换
 * @param transformBeforeEdit 编辑某行数据时，编辑前对其进行变换。注意：未对table中的列表数据进行变换，只是在编辑前，对编辑数据进行变换
 */

export interface EasyProTableProps<T extends BaseRecord, Q extends BasePageQuery, ValueType = 'text'> {
  //list props
  idKey: keyof T //primary key, _id for mongoDB doc, id for sql record
  cacheKey?: string //不同的搜索条件initialQuery，应给出不同的缓存键值，如： appId+"/fan/"+scene，否则可能共用列表值
  name: string //cacheKey 可能为空，而搜索条件依赖于cacheKey，当cacheKey为空时需要使用name区别
  initialQuery?: Q //列表初始查询条件
  listApi: string, //请求列表api，如'/api/oa/admin/list'
  needLoadMore?: boolean //默认为true，是否显示加载更多按钮 
  listTransform?: (list: T[], args?: any) => T[] //对列表数据进行变换 第二个参数是变换时所需附加参数
  listTransformArgs?: any //用于传递给listTransform的实参
  lastIdFunc?: (T) => string //如果提供，将使用该函数从列表记录项中获取lastId

  //列表中的操作
  actions?: ProColumns<T, ValueType> //自定义操作Action
  extraActions?: (row: T) => ReactNode | ReactNode[] //在默认操作列中追加的自定义动作，不影响默认编辑/删除
  disableActions?: boolean //没有明确禁止，且有任意saveApi、delApi则添加actions。提供且为true，则明确要求关闭actions  

  delApi?: string, // 不提供则无删除按钮，删除Api， 如"/api/ad/admin/del" ，将自动再最后拼接id，最后拼接为："/api/ad/admin/del/{id}"
  disableDel?: (e: T) => boolean //提供了且返回true，则关闭该项删除功能


  //新增或编辑时用到的属性
  formTitle?: string //仅用于新增/编辑弹窗标题，优先于路由配置中的名称；不会传给 ProTable（antd Table 的 title 必须是函数）
  initialValues?: Partial<T> //新增时的给定初始值，用于传递给EasySchemaFormEditor
  layoutType?: 'ModalForm' | 'DrawerForm'//editor中的layout类型，用于传递给EasySchemaFormEditor
  
  editForm?: 'ModalForm' | 'DrawerForm' | ((e?: Partial<T>) => string | 'ModalForm' | 'DrawerForm' | undefined)
  saveApi?: string, //若有新增&编辑保存功能，需提供saveApi
  disableEdit?: (e: T) => boolean //提供了并且返回true则可编辑，则该项不可编辑
  disableAdd?:  boolean //在有saveApi时，仍可关闭新增，只需提供了并且为true，当没提供saveApi也没有新增功能
  
  transformBeforeEdit?: (data?: Partial<T>) => Partial<T> | undefined//编辑某行数据时，编辑前对其进行变换。注意：未对table中的列表数据进行变换
  transformBeforeSave?: (data: T) => T | undefined //提提交保存前对提交的数据进行修改变换
  
  formColumns?: ProFormColumnsType<T, ValueType>[] //特殊情形下，使用单独的配置
}



export interface EditProps<T extends BaseRecord, Q extends BasePageQuery, ValueType='text'> {
  formTitle?: string,//用于编辑时的对话框标题名称，EasyProTableProps.title优先于路由配置中的title
  tableProps: EasyProTableProps<T, Q, ValueType>,
  style: 'Button' | 'Link',
  isAdd: boolean,
  record?: Partial<T>,
  columns?: ProColumns<T, ValueType>[] | ProFormColumnsType<T, ValueType>[],
  //formColumns?: ProFormColumnsType<T>[] //特殊情形下，使用单独的配置
}

/**
 * @param key 若缓存结果则需提供，且下次首先将从缓存中获取
 * @param url GET请求的url
 * @param query GET请求参数
 * @param convertFunc 请求结果转换，若不需转换则无需提供
 */
export interface EasyAsyncSelectProps<T extends BaseRecord, Q extends BasePageQuery = BasePageQuery> {
  key?: string //缓存键
  url: string //请求url
  query?: Q //请求参数
  convertFunc?: (item: T) => { label: string, value?: string | number | object } //将请求结果转换为select option
}


export const asyncSelectProps2Request = <T extends BaseRecord, Q extends BasePageQuery>(props: EasyAsyncSelectProps<T, Q>, cb?: (data: any) => void, method: "GET" | "POST" | "PUT" | "DELETE" = "GET") => {
  //console.log(props)
  //const queryStr = query2Params()
  return cachedFetchPromise(props.url, method, props.query, props.key, StorageType.OnlySessionStorage, undefined, (bizData: any) => {
    if(cb) cb(bizData)
    return bizData.map((e: any) => props.convertFunc ? props.convertFunc(e) : e)
  })
}
export const asyncSelect2Request = <T extends BaseRecord>(url: string, key?: string, query?: any, method: "GET" | "POST" | "PUT" | "DELETE" = "GET", convertFunc?: (item: T) => { label: string, value?: string | number | object } ) => {
  //console.log(JSON.stringify(params))
  //const queryStr = query2Params()
  return cachedFetchPromise(url, method, query, key, StorageType.OnlySessionStorage, undefined, (bizData: any) => bizData.map((e: any) => convertFunc ? convertFunc(e) : e))
}