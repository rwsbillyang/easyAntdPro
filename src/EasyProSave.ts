import { createElement } from 'react';
import { dispatch } from 'use-bus';
import { ExclamationCircleFilled } from '@ant-design/icons';

import { Cache, cachedFetch, cachedFetchPromise, type BaseRecord } from '@rwsbillyang/usecache';

import { EasyProConfig } from './EasyProConfig';
import { dispatchEasyListChange } from './EasyListEvents';
import { getMessage, getModal, showError } from './antdApp';

/**
 * @param values 需要保存的新值，将与旧值合并，因为编辑时并不是编辑全部信息，新值只有form中的信息
 * @param idKey 保存成功后的动作：更新缓存需要
 * @param oldValue 旧值，未被编辑的值将存在于旧值中
 * @param saveApi 必须提供，否则给出错误提示
 * @param transformBeforeSave 保存前对值进行变换
 * @param onSaveOK 保存成功后的动作，若不提供将使用缺省的更新缓存操作 参数data是保存后后端返回的更新的值，往往新增了id字段
 * @param isAdd 是否新增
 * @param listApi 保存成功后的动作 更新缓存后需决定向哪个列表发送消息
 * @param cacheKey 保存成功后的动作：更新缓存需要
 */
export function saveOne<T extends BaseRecord>(
  values: T,
  idKey: keyof T,
  oldValue?: Partial<T>,
  saveApi?: string,
  transformBeforeSave?: (data: T) => T | undefined,
  onSaveOK?: (data: T) => void,
  isAdd?: boolean,
  listApi?: string,
  cacheKey?: string
) {
  if (!saveApi) {
    console.warn("no saveApi")
    getMessage().error("not config saveApi")
    return false
  }

  if (EasyProConfig.EnableLog) {
    console.log("saveOne: oldValues=", oldValue)
    console.log("saveOne:  values=", values)
  }
  const newValues: T = Object.assign({ ...oldValue }, values)
  if (EasyProConfig.EnableLog) {
    console.log("after values merge oldValues, new values=", newValues)
  }

  const onOK = onSaveOK || ((data: T) => {
    getMessage().success('保存成功');

    const action = isAdd === undefined ? 'addOrEdit' : isAdd ? 'add' : 'edit';
    if (cacheKey) {
      if (isAdd === undefined) {
        if (!Cache.onEditOne(cacheKey, data, idKey)) {
          Cache.onAddOne(cacheKey, data)
        }
      } else if (isAdd) {
        Cache.onAddOne(cacheKey, data)
      } else {
        Cache.onEditOne(cacheKey, data, idKey)
      }
      if (listApi) {
        dispatchEasyListChange<T>({ action, listApi, cacheKey, idKey, record: data })
        dispatch("cacheUpdate-" + listApi)
      }
    } else {
      dispatchEasyListChange<T>({ action, listApi, idKey, record: data })
      if (isAdd === undefined) {
        dispatch({ type: "refreshList-addOrEdit-" + listApi, e: data })
      } else if (isAdd) {
        dispatch({ type: "refreshList-add-" + listApi, e: data })
      } else {
        dispatch({ type: "refreshList-edit-" + listApi, e: data })
      }
    }
  })

  const transformedData = transformBeforeSave ? transformBeforeSave(newValues) : newValues
  if (!transformedData) {
    return false
  }

  cachedFetchPromise<T, T>(saveApi, 'POST', transformedData)
    .then((data) => {
      if (data === undefined || data === null) {
        console.log("no data return after save")
        getMessage().warn("no data return after save")
      } else {
        onOK(data)
      }
      return new Promise((resolve) => { resolve(true) });
    }).catch((err) => {
      console.warn("some wrong occurs when saveOne: ", err)
      showError(err, '保存失败')
    })

  return true;
}

/**
 * @param item 待删除项
 * @param idKey 更新缓存比较时，以哪个键为准
 * @param delApi 删除api, 将按`${delApi}/${id}`形式拼接，后端需支持
 * @param listApi 消息通知更新哪个列表
 * @param cacheKey 删除项所对应缓存
 * @param onDelOk 自定义删除成功后的回调，自行更新缓存
 */
export function delOne<T extends object, R = number>(
  item: T,
  idKey: keyof T,
  delApi?: string,
  listApi?: string,
  cacheKey?: string,
  onDelOk?: (resultFromRemoteDelApi: R) => void
) {
  if (!delApi) {
    getMessage().error("not config delApi")
    return
  }

  const id = item[idKey] as (string | number | undefined)
  if (!id) {
    getMessage().error("no id")
    console.warn("no id when del, please set pageProps.key or UseCacheConfig.defaultIdentiyKey")
    return
  }

  const onOK = (resultFromRemoteDelApi: R) => {
    if (onDelOk) onDelOk(resultFromRemoteDelApi)
    else {
      if (EasyProConfig.EnableLog) console.log("successfully del:" + id)
      dispatchEasyListChange<T>({ action: 'del', listApi, cacheKey, idKey, record: item, id })
      if (cacheKey) {
        Cache.onDelOneById(cacheKey, idKey, id)
        dispatch("cacheUpdate-" + listApi)
      } else {
        dispatch({ type: "refreshList-delById-" + listApi, id: id })
      }
      getMessage().success(resultFromRemoteDelApi + "条记录被删除")
    }
  }

  getModal().confirm({
    title: '确定要删除吗？',
    icon: createElement(ExclamationCircleFilled),
    content: '删除后不能恢复',
    onOk: () => {
      cachedFetch<R>({
        url: `${delApi}/${id}`,
        method: "GET",
        attachAuthHeader: true,
        isShowLoading: true,
        onOK: onOK
      });
    }
  });
}
