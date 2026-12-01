import { EasyProConfig } from "./EasyProConfig";
import  {EasyProLayout, type EasyProLayoutProps } from "./EasyProLayout";
import { type EasyRoute } from "./EasyProRoute";
import { EasyProTable, EasySchemaFormEditor } from "./EasyProTable";
import { delOne, saveOne } from "./EasyProSave";
import { type EasyAsyncSelectProps, type EasyProTableProps, type EditProps, asyncSelect2Request, asyncSelectProps2Request } from "./EasyProTableProps";
import { EasySimpleLayout, routesToMenu } from "./EasySimpleLayout";
import { AntdAppBridge, setAntdAppInstance, getAntdAppInstance, message, modal, notification, getMessage, showError } from "./antdApp";
import { useEasyList, type UseEasyListOptions, type UseEasyListResult } from "./useEasyList";
import { EasyProList, type EasyProListProps } from "./EasyProList";
import {
    dispatchEasyListChange,
    type EasyListAction, type EasyListChangeEvent, type UpdateTreeNodeParams,
} from "./EasyListEvents";



export type { EasyProLayoutProps, UpdateTreeNodeParams, EasyRoute, EasyProTableProps,
    EditProps, EasyAsyncSelectProps, UseEasyListOptions, UseEasyListResult, EasyProListProps,
    EasyListAction, EasyListChangeEvent };

//aim: app can import any one from "easyAntdPro"
export {
    EasyProConfig, EasyProLayout,  EasyProTable,
    EasyProList, useEasyList,
    dispatchEasyListChange,
    EasySchemaFormEditor, saveOne, delOne,
    asyncSelectProps2Request, asyncSelect2Request, routesToMenu, EasySimpleLayout,
    AntdAppBridge, setAntdAppInstance, getAntdAppInstance,
    message, modal, notification, getMessage, showError
};


