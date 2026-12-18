import {
    isStrictNumber,
    isStrictBoolean,
    isStrictTrue,
    isStrictFalse,
    isStrictString,
    isStrictSet,
    isPlainObject,
    isObjectOfKeyValue,
    isEmptyObject,
    ToStrictNumber,
    MinABSnumber,
    ToStrictString,
    ToStrictNumBoolStr,
    AddSetMessage,
    StrFromSetMessage,
    CleanObjToNumBoolStr,
    CleanArrayToNumStrBool,
    A2dToCleanObj,
    A2LinesToCleanObj,
    ObjToA2dNumBoolStr,
    AddMessage,
    GetTimeStringWithOffset,
    SendTG,
    FormatMatrixToString,
    GetSpreadsheetID,
    GetGS,
    UpdateGS,
    AppendGS,
    BatchClearGS,
    BatchClearUpdateGS,
    GetSheetsIDfromSheet,
    BatchGetGS,
    ClearGS,
    ConvertRowsToHtmlTable,
    SendEmail,
    Sleep,
    makeRequestBodyArrayofBatchUpdate_clear,
    makeRequestBodyArrayofBatchUpdate_update,
    makeRequestBodyArrayofBatchUpdate_clearUpdate,
    makeRequestBodyArrayofBatchUpdate_append,
    BatchUpdateGS,
    try3times,
    LogsWithTime,
    DATETIME,
    NumberToSameDecimals
} from "./utility.js";

import { CheckAllPosition, SendOrderToBroker, CheckOrderConfirm, CheckFundFee } from "./broker.js";
import { ToWeb_AddNewLine} from "./web.js";

export const CV = {
    noLOCK          : "noLOCK"          ,
    NA              : "NA"              ,
    toGCPRanges     : "toGCP!A:B"       ,
    HuanHang        : "__HuangHang__"   ,
    order_T_LMT     : "LMT"             ,
    order_T_MKT     : "MKT"             ,
    order_BUY       : "B"               ,
    order_SELL      : "S"               ,
    order_FUND      : "F"               ,
    order_pending   : "pending"         ,
    order_waiting   : "waiting"         ,
    order_confirm   : "confirm"         ,
    order_partial   : 'partial'         ,
    order_cancel    : "cancel"          } ;

const TV_StrategyOption = {
    onlyWave        : 'onlyWave'        ,
    onlyGrid        : 'onlyGrid'        ,
    bothWaveGrid    : 'bothWaveGrid'    } ;
const TV_BuyLongShort = {
    AllTime         : 'AllTime'         ,
    InLong          : 'InLong'          ,
    InShort         : 'InShort'         } ;

export async function HandleAllPrice(tvData, thisLogs) {
    const RangeAllPrices = "fromTV!A2:B" ;

    // 清洗来自TV的数据
    Object.keys(tvData).forEach(key => {
        tvData[key] = ToStrictNumBoolStr(tvData[key], 'notAvailableValueFromTV') ;
        if ( isStrictString(tvData[key]) && tvData[key].includes(CV.HuanHang) ) { tvData[key] = tvData[key].replaceAll(CV.HuanHang, '\n').trim() }
    } ) ;

    const spreadsheetID = process.env.SHEET_ID              ;
    const toWriteArray  = ObjToA2dNumBoolStr(tvData)        ;
    const startWriteTime = Date.now()
    await try3times(UpdateGS, spreadsheetID, RangeAllPrices, toWriteArray) ;
    thisLogs.AddNewLogLine(`写入GS用时${Math.round((Date.now()-startWriteTime)/1000)}秒`) ;
}

export const TradeBot = {
    TradeBotNumber : Date.now() ,

    /**
     * 为大对象和子对象创建基本的运行参数 ;
     * 每次子对象创建后, 必须运行这个函数 ;
     * @param {object} tvData 清理后的tvData
     * @returns 因为有try/catch, 不会抛错
     * @returns {boolean}   true: 成功
     * @returns {string}    string:出错信息
     */
    async CreateBasicAttr(tvData, thisLogs) {
        this.TradeBotNumber     =  TradeBot.TradeBotNumber                          ;
        this.TradeBotNumberTime =  GetTimeStringWithOffset(8, this.TradeBotNumber)  ;
        this.thisLogs           =  thisLogs                                         ;
        this.tvData             =  tvData                                           ;
        this.gcpGetTime         =  tvData.gcpGetTime                                ;
        this.LockTime           =  tvData.timestamp                                 ;
        this.lockName           =  'T' + String(this.LockTime)                      ;
        this.task_setGSLOCK     =  null                                             ;
        this.task_gslock_fail   =  false                                            ;
        this.task_gslock_isOK   =  false                                            ;
        this.batchUpdateList    =  []                                               ;
        this.alertMessageSet    =  new Set()                                        ;
        this.toSendEmail        =  false                                            ;
        AddSetMessage(this.alertMessageSet, tvData.thisAlertMessage) ;

        this.tbName_TGID           =  tvData.botNumber + '_TGID'           ; // 全局中保存的发送命令的ID
        this.tbName_tgReset        =  tvData.botNumber + '_tgReset'        ; // 全局中的归零信号名
        this.tbName_tgSTOP         =  tvData.botNumber + '_tgSTOP'         ; // 全局中的停止本机器人信号名
        this.tbName_tgSTOP_resp    =  tvData.botNumber + '_tgSTOP_resp'    ; // 全局中的停止本机器人信号已收到名
        this.tbName_tgToReadGSCMD  =  tvData.botNumber + '_tgToReadGSCMD'  ; // 全局中的去读取gs command信号已收到名
        this.tbName_isLocked       =  tvData.botNumber + '_isLocked'       ; // 全局中判断是否locked的名
        this.tbName_lastLockTime   =  tvData.botNumber + '_lastLockTime'   ; // 全局中的锁名
        this.tbName_runningWell    =  tvData.botNumber + '_runningWell'    ; // 全局中的出错名
        this.tbName_spreadsheetID  =  tvData.botNumber + '_spreadsheetID'  ; // 全局中保存的spreadsheetID, 避免每次重新读取
        this.tbName_sheetsID       =  tvData.botNumber + '_sheetsID'       ; // 全局中保存的sheetsID, 避免每次重新读取
        this.tbName_gsData         =  tvData.botNumber + '_gsData'         ; // 全局中保存的gsData, 避免每次重新读取

        if (!Object.hasOwn(TradeBot, this.tbName_tgReset       )) { TradeBot[this.tbName_tgReset      ] = false       }
        if (!Object.hasOwn(TradeBot, this.tbName_tgSTOP        )) { TradeBot[this.tbName_tgSTOP       ] = false       }
        if (!Object.hasOwn(TradeBot, this.tbName_tgSTOP_resp   )) { TradeBot[this.tbName_tgSTOP_resp  ] = false       }
        if (!Object.hasOwn(TradeBot, this.tbName_tgToReadGSCMD )) { TradeBot[this.tbName_tgToReadGSCMD] = false       }

        if (!Object.hasOwn(TradeBot, this.tbName_isLocked      )) { TradeBot[this.tbName_isLocked     ] = false       } // 在全局中设置是否已经被锁
        if (!Object.hasOwn(TradeBot, this.tbName_lastLockTime  )) { TradeBot[this.tbName_lastLockTime ] = 0           } // 在全局中设锁
        if (!Object.hasOwn(TradeBot, this.tbName_runningWell   )) { TradeBot[this.tbName_runningWell  ] = new Set()   } // 在全局中设runningWell
        if (!Object.hasOwn(TradeBot, this.tbName_spreadsheetID )) { TradeBot[this.tbName_spreadsheetID] = null        } // 在全局中设置spreadsheetID
        if (!Object.hasOwn(TradeBot, this.tbName_sheetsID      )) { TradeBot[this.tbName_sheetsID     ] = {}          } // 在全局中设置sheetsID
        if (!Object.hasOwn(TradeBot, this.tbName_gsData        )) { TradeBot[this.tbName_gsData       ] = {}          } // 在全局中设置gsData


        // 可以通过TG-RESET信号来重置全局锁 和 报错信息
        let toResetGSLOCK = false ;
        if (isStrictTrue(TradeBot[this.tbName_tgReset])) { 
            TradeBot[this.tbName_tgSTOP       ]     = false         ;
            TradeBot[this.tbName_tgSTOP_resp  ]     = false         ;
            TradeBot[this.tbName_tgReset      ]     = false         ;
            TradeBot[this.tbName_isLocked     ]     = false         ;
            TradeBot[this.tbName_lastLockTime ]     = 0             ;
            TradeBot[this.tbName_runningWell  ]     = new Set()     ;
            TradeBot[this.tbName_spreadsheetID]     = null          ;
            TradeBot[this.tbName_sheetsID     ]     = {}            ;
            TradeBot[this.tbName_gsData       ]     = {}            ;

            toResetGSLOCK = true ;

            SendTG(`${tvData.botNumber} RESET命令已收到`, 'RESET已设置', TradeBot[this.tbName_TGID]).catch(() => { });
        }

        if (isStrictTrue(TradeBot[this.tbName_tgSTOP])) {
            if (isStrictFalse(TradeBot[this.tbName_tgSTOP_resp])) {
                SendTG(`${tvData.botNumber} STOP命令已收到`, 'STOP已设置,  停止继续处理本信号', TradeBot[this.tbName_TGID]).catch(() => { });
                TradeBot[this.tbName_tgSTOP_resp] = true;
            }
            return {NotError: 'STOP已设置, 停止继续处理本信号'} ;
        }


        // 在全局中有报错的话, 直接退出
        if (!this.isRunningWell()) { return { NotError: '发现之前的运行中有错误, 本次信号没必要再处理, 提前退出, 以前的错误为: \n' + StrFromSetMessage(TradeBot[this.tbName_runningWell]) } }

        if (TradeBot[this.tbName_lastLockTime] > this.LockTime) { return { NotError: '已处理更新的信号, 本信号没必要在处理' } }
        // 正常情况下一个信号运行绝对不会超过5分钟; 一旦发生这种情况, 肯定是发生了不可挽回的错误, 直接抛错退出当前信号处理就可以了
        if (isStrictTrue(TradeBot[this.tbName_isLocked]) && Date.now() - TradeBot[this.tbName_lastLockTime] > 5 * 60 * 1000) { return { NotError: '上一个信号长时间未解锁, 肯定遇到了无法挽回的错误, 但错误未被记录, 本信号不再处理, 需手动检查' } }
        // 如果现在有锁的话, 等待当前正在处理的信号完成, 当信号已经过去60s后, 不再处理
        while (isStrictTrue(TradeBot[this.tbName_isLocked]) && Date.now() - this.LockTime < 60 * 1000) { await Sleep(1000) }
        // 已经超过60s, 或者大锁被释放
        if (isStrictTrue(TradeBot[this.tbName_isLocked])) { return { NotError: '上一个信号仍在运行, 本信号已等待60s, 丢弃本信号' } }
        // 大锁被清空后, 马上抢大锁
        if (isStrictFalse(TradeBot[this.tbName_isLocked])) {
            TradeBot[this.tbName_isLocked] = true;
        }
        // 至此, 已经在大TradeBot对象中, 给当前botNumber上锁, 其他botNumber几乎不可能再抢占到 大TradeBot锁
        // 在GS中上锁前, 会再次检查 大TradeBot 中的锁, 确保万无一失

        if (TradeBot[this.tbName_spreadsheetID] === null) {
            try { TradeBot[this.tbName_spreadsheetID] = await try3times(GetSpreadsheetID, tvData.botNumber) }
            catch (e) { return this.returnRunningWellErrMessage('获取spreadsheetID失败', e.message) }
        }
        if (isStrictString(TradeBot[this.tbName_spreadsheetID])) {this.spreadsheetID = TradeBot[this.tbName_spreadsheetID] }

        if (isEmptyObject(TradeBot[this.tbName_sheetsID])) {
            try { TradeBot[this.tbName_sheetsID] = await try3times(GetSheetsIDfromSheet, this.spreadsheetID) }
            catch (e) { return this.returnRunningWellErrMessage('获取sheetsID失败', e.message) }
        }
        if (!isEmptyObject(TradeBot[this.tbName_sheetsID]) && isObjectOfKeyValue(TradeBot[this.tbName_sheetsID])) {this.sheetsID = TradeBot[this.tbName_sheetsID] }

        if (isEmptyObject(TradeBot[this.tbName_gsData]) ) {
            thisLogs.AddNewLogLine('缓存中未发现gsData数据, 去执行Get_gsData()');
            const r_Get_gsData = await this.get_gsData();
            if (!isStrictTrue(r_Get_gsData) || isStrictString(r_Get_gsData)) { return this.returnRunningWellErrMessage('Get_gsData() 失败', r_Get_gsData ?? '') }
            else { thisLogs.AddNewLogLine('Get_gsData()成功') }
        } else {
            thisLogs.AddNewLogLine('直接从缓存中获取gsData') ;
            this.toGCPData              =  TradeBot[this.tbName_gsData].toGCPData            ;
            this.mainData               =  TradeBot[this.tbName_gsData].mainData             ;
            this.ingOrderTitleA         =  TradeBot[this.tbName_gsData].ingOrderTitleA       ;
            this.ingOrderData           =  TradeBot[this.tbName_gsData].ingOrderData         ;
            this.uncloseOrdersTitleA    =  TradeBot[this.tbName_gsData].uncloseOrdersTitleA  ;
            this.uncloseOrdersA2d       =  TradeBot[this.tbName_gsData].uncloseOrdersA2d     ;
            this.tradeHistoryTitleA     =  TradeBot[this.tbName_gsData].tradeHistoryTitleA   ;
            if (this.TradeBotNumber !== this.mainData.TradeBotNumber) { return this.returnRunningWellErrMessage('直接从缓存获取gsData失败','this.TradeBotNumber !== this.mainData.TradeBotNumber') }
            if (TradeBot[this.tbName_lastLockTime] !== this.mainData.timestamp) { return this.returnRunningWellErrMessage('直接从缓存获取gsData失败','lastLockTime !== this.mainData.timestamp') }
        }

        if (this.mainData.TradingSymbol !== tvData.TradingSymbol) { return this.returnRunningWellErrMessage('GS和TV中的TradingSymbol不符')  }
        // if (this.mainData.leverage      !== tvData.leverage     ) { return this.returnRunningWellErrMessage('GS和TV中的leverage不符')       }
        // if (this.mainData.MaxGrid       !== tvData.MaxGrid      ) { return this.returnRunningWellErrMessage('GS和TV中的MaxGrid不符')        }



        TradeBot[this.tbName_lastLockTime] = this.LockTime;

        if (TradeBot[this.tbName_tgToReadGSCMD]) {
            const tgRspTitle = `${tvData.botNumber} 读取gsCommand命令已收到`;
            thisLogs.AddNewLogLine('收到命令去读取 gs command');

            const commandData = A2dToCleanObj(await try3times(GetGS, this.spreadsheetID, this.toGCPData.CommandRange));
            const r_makeGSCMD = await this.makeGSCMD(commandData);
            let thisLog;
            if (isStrictString(r_makeGSCMD)) { thisLog = r_makeGSCMD }
            if (isStrictTrue(r_makeGSCMD)) { thisLog = '读取 gs command 成功' }

            thisLogs.AddNewLogLine(thisLog);
            SendTG(tgRspTitle, thisLog, TradeBot[this.tbName_TGID]).catch(() => { });

            TradeBot[this.tbName_tgToReadGSCMD] = false;
        }

        this.thereUnuseTargetLowTouch = this.getThisTvMainData('thereUnuseTargetLowTouch');
        this.thereUnuseTargetHghTouch = this.getThisTvMainData('thereUnuseTargetHghTouch');
        if (!isStrictBoolean(this.thereUnuseTargetLowTouch)) { this.thereUnuseTargetLowTouch = false }
        if (!isStrictBoolean(this.thereUnuseTargetHghTouch)) { this.thereUnuseTargetHghTouch = false }

        const lstTargetHgh      = this.getThisTvMainData('lstTargetHgh')          ; // TV中
        const lstTargetLow      = this.getThisTvMainData('lstTargetLow')          ; // TV中
        const lstTouchHghTime   = this.getThisTvMainData('lstTouchHghTime')       ; // TV中
        const lstTouchLowTime   = this.getThisTvMainData('lstTouchLowTime')       ; // TV中

        this.lstRcdTargetHgh    = this.getThisTvMainData('lstRcdTargetHgh')     ; // GS中
        this.lstRcdTargetLow    = this.getThisTvMainData('lstRcdTargetLow')     ; // GS中
        this.lstRcdTouchHghTime = this.getThisTvMainData('lstRcdTouchHghTime')  ; // GS中
        this.lstRcdTouchLowTime = this.getThisTvMainData('lstRcdTouchLowTime')  ; // GS中

        this.markTouchTargetHgh = false ;
        this.markTouchTargetLow = false ;

        if (!isStrictNumber(this.lstRcdTouchHghTime)) {
            this.markTouchTargetHgh     = false             ;
            this.lstRcdTouchHghTime     = lstTouchHghTime   ;
            this.lstRcdTargetHgh        = lstTargetHgh      ;
        }
        if (isStrictNumber(this.lstRcdTouchHghTime) && this.lstRcdTouchHghTime < lstTouchHghTime) {
            this.markTouchTargetHgh         = true              ;
            this.thereUnuseTargetHghTouch   = true              ;   
            this.thereUnuseTargetLowTouch   = false             ;   
            this.lstRcdTouchHghTime         = lstTouchHghTime   ;
            this.lstRcdTargetHgh            = lstTargetHgh      ;
            AddSetMessage(this.alertMessageSet, "↑ mark TouchTargetHgh") ;
        }
        if (!isStrictNumber(this.lstRcdTouchLowTime)) {
            this.markTouchTargetLow     = false             ;
            this.lstRcdTouchLowTime     = lstTouchLowTime   ;
            this.lstRcdTargetLow        = lstTargetLow      ;
        }
        if (isStrictNumber(this.lstRcdTouchLowTime) && this.lstRcdTouchLowTime < lstTouchLowTime) {
            this.markTouchTargetLow         = true              ;
            this.thereUnuseTargetLowTouch   = true              ;
            this.thereUnuseTargetHghTouch   = false             ;
            this.lstRcdTouchLowTime         = lstTouchLowTime   ;
            this.lstRcdTargetLow            = lstTargetLow      ;
            AddSetMessage(this.alertMessageSet, "↓ mark TouchTargetLow") ;
        }



        let currentLock = this.getThisTvMainData('LOCK') ;
        if (this.mainData.timestamp > this.LockTime) { this.releaseTradeBotLOCK(); return { NotError: '经检查GS,已处理更新的信号, 本信号丢弃' }; }
        if (TradeBot[this.tbName_lastLockTime] !== this.LockTime) { this.releaseTradeBotLOCK(); return this.returnRunningWellErrMessage('检查gsLOCK失败','临上GS锁前, 再次检查大锁, 发现大锁已被别的信号抢去'); }
        if (currentLock !== CV.noLOCK && !toResetGSLOCK) {
            this.releaseTradeBotLOCK() ;
            return this.returnRunningWellErrMessage('检查gsLOCK失败', '上一次运行大TradeBot锁被释放的情况下, GS锁未被释放'); 
        }

        // 发送设置GSLOCK任务, 写入不成功是小概率事件, 不必等待结果, 只在运行到重要情况前确认
        if (currentLock === CV.noLOCK || toResetGSLOCK) {
            // await UpdateGS(this.spreadsheetID, toGCPData.lockRange, [[this.lockName]]);
            thisLogs.AddNewLogLine('去GS设锁， 不等待，后续必要时检查设锁状态')
            this.task_setGSLOCK = try3times(UpdateGS, this.spreadsheetID, this.toGCPData.lockRange, [[this.lockName]])
                .catch((e) => {
                    this.task_gslock_fail = true;
                    this.thisLogs.AddNewLogLine('设GS锁失败: ' + e.message);
                    const r_releaseTradeBotLOCK = this.releaseTradeBotLOCK();
                    if (!isStrictTrue(r_releaseTradeBotLOCK)) { this.thisLogs.AddNewErrLogLine('TradeBot锁释放失败') }
                    else { this.thisLogs.AddNewLogLine('TradeBot锁已释放') }
                })
                .finally(() => {
                    if(!this.task_gslock_fail) {
                        this.task_gslock_isOK = true ;
                        this.thisLogs.AddNewLogLine('设GS锁成功') ;
                    }
                }) ;
        }

        return true ; 

    } , // 执行完此后, 已获得 大TradeBot锁, 设GS锁执行中, 等真正需要的时候，检查是否执行成功 

    getThisTvMainData(key) {
        return this[key] ?? this.tvData?.[key] ?? this.mainData?.[key];
    } ,

    /**
     * 释放大锁
     * @returns true: 解锁成功
     * @returns string: 解锁校验出错
     */
    releaseTradeBotLOCK() {
        const tbName_lastLockTime   = this.getThisTvMainData('tbName_lastLockTime') ;
        const tbName_isLocked       = this.getThisTvMainData('tbName_isLocked')     ;
        const LockTime              = this.getThisTvMainData('LockTime')            ;

        if (TradeBot[tbName_lastLockTime] !== LockTime) { return '释放大锁失败, 此信号无权解锁' }
        else { TradeBot[tbName_isLocked] = false; return true; }
    } ,

    /**
     * 将新的出错信息写入 大TradeBot对象 中
     * @param {string} errMessage 
     */
    addRunningWellMessage(errMessage) { AddSetMessage(TradeBot[this.tbName_runningWell], errMessage) } ,

    returnRunningWellErrMessage(errTitle, errContent) {
        const errMessage = `${errTitle}: ${errContent}`.trim() ;
        this.addRunningWellMessage(errMessage) ;
        return errMessage ;
    } ,

    /**
     * 依据runningWellSet中是否有元素来判断是否有运行错误
     * @returns true: 运行中无错误
     * @returns false: 运行中有错误
     */
    isRunningWell() { return TradeBot[this.tbName_runningWell].size === 0 } ,

    async gslock_waitOK() {
        await this.task_setGSLOCK ;
        if (this.task_gslock_isOK) {return true} 
        else {return '检查发现GS锁设置失败'}
    } ,

    async makeGSCMD(commandData) {
        const mainData  = this.getThisTvMainData('mainData')    ;
        const toGCPData = this.getThisTvMainData('toGCPData')   ;


        this.thereCommandFromGS = false ; // 最高等级的交易命令, 直接来自GS的交易信号, 需要亲自手动设置
        if (isStrictTrue(mainData.initiated)               &&    
            Object.hasOwn(commandData, 'thisCommandBeRead')     &&
            Object.hasOwn(commandData, 'noCommandError')        &&
            isStrictFalse(commandData.thisCommandBeRead)        &&
            isStrictTrue(commandData.noCommandError)            )  {
            commandData.thisCommandBeRead = true ;
            await try3times(UpdateGS, this.spreadsheetID, toGCPData.commandReadRange, [[commandData.thisCommandBeRead]]) ;
            let checkCommandRead = ToStrictNumBoolStr( (await try3times(GetGS, this.spreadsheetID, toGCPData.commandReadRange))[0][0] ) ;
            if (checkCommandRead !== commandData.thisCommandBeRead) {
                // 再重试一次, 重新写, 等2s再重新读
                await try3times(UpdateGS, this.spreadsheetID, toGCPData.commandReadRange, [[commandData.thisCommandBeRead]]) ;
                checkCommandRead = ToStrictNumBoolStr( (await try3times(GetGS, this.spreadsheetID, toGCPData.commandReadRange))[0][0] ) ;
                if (checkCommandRead !== commandData.thisCommandBeRead) {
                    throw new Error('读取并设置commandFromGS 失败') ;
                }
            }
            this.thereCommandFromGS = true ;
            this.commandData = commandData;
            return true ;
        } else { return '未发现待读取gs command' }
    } ,

    /**
     * 获取GS数据, 并写入子对象中
     * 无返回值, 直接在对象上修改
     * @returns 因为有try/catch, 不会抛错
     * @returns true: 获取数据并写入对象成功
     * @returns string: 具体的出错信息
     */
    async get_gsData() {
        try {
            const toGCPData = Object.hasOwn(this, 'toGCPData') && Object.hasOwn(this.toGCPData, 'mainRange')    ?
                this.toGCPData                                                                                  :
                A2dToCleanObj(await try3times(GetGS, this.spreadsheetID, CV.toGCPRanges))                       ;

            const getDataList = [] ; // 下面的顺序不能乱，因为后面的数据获取需要依据上面的数据
            getDataList.push({name: 'toGCPData'             , range: CV.toGCPRanges                     }) ;
            getDataList.push({name: 'mainData'              , range: toGCPData.mainRange                }) ;
            getDataList.push({name: 'ingOrderTitleA'        , range: toGCPData.ingOrderTitleLine        }) ;
            getDataList.push({name: 'ingOrderData'          , range: toGCPData.ingOrderLine             }) ;
            getDataList.push({name: 'uncloseOrdersTitleA'   , range: toGCPData.uncloseOrdersTitleLine   }) ;
            getDataList.push({name: 'uncloseOrdersA2d'      , range: toGCPData.uncloseOrdersRange       }) ;
            getDataList.push({name: 'tradeHistoryTitleA'    , range: toGCPData.tradeHistoryTitleLine    }) ;

            const rangesList = getDataList.map(v => v.range) ;
            const valuesArray   = await try3times(BatchGetGS, this.spreadsheetID, rangesList);

            const gsData = TradeBot[this.tbName_gsData] ;
            for (const [i, v] of getDataList.entries()) {
                if (v.name === 'toGCPData') {
                    const rawDataA2d = valuesArray[i];
                    gsData.toGCPData = A2dToCleanObj(rawDataA2d);
                } else if (v.name === 'mainData') {
                    const rawDataA2d = valuesArray[i];
                    gsData.mainData = A2dToCleanObj(rawDataA2d);
                } else if (v.name === 'ingOrderTitleA') {
                    const rawDataA2d = valuesArray[i];
                    gsData.ingOrderTitleA = CleanArrayToNumStrBool(rawDataA2d[0]);
                } else if (v.name === 'ingOrderData') {
                    const rawDataA2d = valuesArray[i];
                    const ingOrderLineA = gsData.mainData.ing_orderStatus === CV.order_waiting ? CleanArrayToNumStrBool(rawDataA2d[0]) : [];
                    gsData.ingOrderData = gsData.mainData.ing_orderStatus === CV.order_waiting ? A2LinesToCleanObj([gsData.ingOrderTitleA, ingOrderLineA]) : {};
                } else if (v.name === 'uncloseOrdersTitleA') {
                    const rawDataA2d = valuesArray[i];
                    gsData.uncloseOrdersTitleA = CleanArrayToNumStrBool(rawDataA2d[0]);
                } else if (v.name === 'uncloseOrdersA2d') {
                    const rawDataA2d = valuesArray[i];
                    gsData.uncloseOrdersA2d = isStrictTrue(gsData.mainData.therePosition) ? (rawDataA2d).map(lines => CleanArrayToNumStrBool(lines)) : [];
                } else if (v.name === 'tradeHistoryTitleA') {
                    const rawDataA2d = valuesArray[i];
                    gsData.tradeHistoryTitleA = CleanArrayToNumStrBool(rawDataA2d[0]);
                } else { throw new Error('get data from gs error') }
            }

            if (gsData.mainData.TradingSymbol !== this.tvData.TradingSymbol) {
                const errMessage = 'The TradingSymbol in GS is different from TV' ;
                this.addRunningWellMessage(errMessage) ; // 这是很严重的错误, 需要记录
                throw new Error(errMessage) ;
            }

            this.toGCPData              =  TradeBot[this.tbName_gsData].toGCPData            ;
            this.mainData               =  TradeBot[this.tbName_gsData].mainData             ;
            this.ingOrderTitleA         =  TradeBot[this.tbName_gsData].ingOrderTitleA       ;
            this.ingOrderData           =  TradeBot[this.tbName_gsData].ingOrderData         ;
            this.uncloseOrdersTitleA    =  TradeBot[this.tbName_gsData].uncloseOrdersTitleA  ;
            this.uncloseOrdersA2d       =  TradeBot[this.tbName_gsData].uncloseOrdersA2d     ;
            this.tradeHistoryTitleA     =  TradeBot[this.tbName_gsData].tradeHistoryTitleA   ;

            this.alReadyGotGS = true ;
            return true ;

        } catch (e) { return e.message.trim() }
    } ,

    /**
     * initiate 仅仅是系统首次初始化 ; 
     * @returns 因为有try/catch, 不会抛错
     * @returns true: 初始化成功, 或者已经初始化过, 不必再次初始化
     * @returns string: 具体的出错信息
     */
    async ToCheckInitiate() {
        try {
            const thisLogs              = this.getThisTvMainData('thisLogs')            ;
            const tvData                = this.getThisTvMainData('tvData')              ;
            const timestamp             = this.getThisTvMainData('timestamp')           ;
            const TradingSymbolPrice    = this.getThisTvMainData('TradingSymbolPrice')  ;
            const BaseCoinPrice         = this.getThisTvMainData('BaseCoinPrice')       ;
            const mainData              = this.getThisTvMainData('mainData')            ;
            const realTradeTime         = this.getThisTvMainData('realTradeTime')       ;
            const toGCPData             = this.getThisTvMainData('toGCPData')           ;
            const initiated             = this.getThisTvMainData('initiated')           ;
            const inFund                = this.getThisTvMainData('inFund')              ;
            const inCoin                = this.getThisTvMainData('inCoin')              ;

            if (isStrictTrue(initiated)) {return true}

            const r_gslock = await this.gslock_waitOK() ;
            if (!isStrictTrue(r_gslock)) { throw new Error(ToStrictString(r_gslock)) }

            // 初始化时间不能在GS中预设的交易开始时间之后
            if (timestamp > realTradeTime) {throw new Error('初始化时间不能在GS中预设的交易开始时间之后') }

            // 下面是初始化过程
            // 系统处于未初始化状态
            const iD = {} ;
            iD.initiated            =   true                                                                        ;
            iD.initiateTime         =   timestamp                                                            ;
            iD.inTradingSymbolPrice =   TradingSymbolPrice                                                   ;
            iD.inBaseCoinPrice      =   BaseCoinPrice                                                        ;
            iD.initialFund          =   inFund + inCoin * BaseCoinPrice                    ;
            iD.hghestFund           =   iD.initialFund                                                              ;
            iD.lowestFund           =   iD.initialFund                                                              ;
            iD.initialCoin          =   iD.initialFund / BaseCoinPrice                                       ;
            iD.hghestCoin           =   iD.initialCoin                                                              ;
            iD.lowestCoin           =   iD.initialCoin                                                              ;

            const i_toClearRangeSet     =  new Set()    ;
            const i_toBatchUpdateList   =  []           ;

            i_toClearRangeSet.add(toGCPData.ingOrderLine       )  ;
            i_toClearRangeSet.add(toGCPData.uncloseOrdersRange )  ;
            i_toClearRangeSet.add(toGCPData.tradeHistoryRange  )  ;
            i_toClearRangeSet.add(toGCPData.HghLowRange        )  ;
            i_toClearRangeSet.add(toGCPData.simBrokerRange     )  ;
            i_toClearRangeSet.add(toGCPData.BrokerRange        )  ;
            i_toClearRangeSet.add(toGCPData.toWriteMainRange   )  ;

            const toClearRangeList = Array.from(i_toClearRangeSet).map(v => makeRequestBodyArrayofBatchUpdate_clear({
                sheetID: this.sheetsID[v.split('!')[0]],
                range: v
            }));

            i_toBatchUpdateList.push(...toClearRangeList) ;

            const newHghLowV    = [ [iD.initiated           ]    ,
                                    [iD.initiateTime        ]    ,
                                    [iD.inTradingSymbolPrice]    ,
                                    [iD.inBaseCoinPrice     ]    ,
                                    [iD.initialFund         ]    ,
                                    [iD.hghestFund          ]    ,
                                    [iD.lowestFund          ]    ,
                                    [iD.initialCoin         ]    ,
                                    [iD.hghestCoin          ]    ,
                                    [iD.lowestCoin          ]    ]   ;



            i_toBatchUpdateList.push(...makeRequestBodyArrayofBatchUpdate_clearUpdate(
                {
                    sheetID: this.sheetsID[toGCPData.HghLowRange.split('!')[0]],
                    range: toGCPData.HghLowRange,
                    values: newHghLowV
                }));

            thisLogs.AddNewLogLine('去GS更新initiate') ;
            await try3times(BatchUpdateGS, this.spreadsheetID, i_toBatchUpdateList) ;

            const r_Get_gsData = await this.get_gsData();
            const initiated_new = this.getThisTvMainData('initiated') ;
            if (!isStrictTrue(r_Get_gsData) || !isStrictTrue(initiated_new)) { throw new Error('初始化后经校验初始化结果未更新') }
            thisLogs.AddNewLogLine('在GS更新initiate成功') ;

            AddSetMessage(this.alertMessageSet, 'just initiated')  ;
            
            return true ;

        } catch (e) { return this.returnRunningWellErrMessage('ToCheckInitiate()失败', e.message) }
    } ,

    async CheckAllPosition_withBroker() {
        const thisLogs              =  this.getThisTvMainData('thisLogs')           ;
        const TradingSymbolPrice    =  this.getThisTvMainData('TradingSymbolPrice') ;
        const ingOrderData          =  this.getThisTvMainData('ingOrderData')       ;
        const leverage              =  this.getThisTvMainData('leverage')           ;
        const isReal                =  this.getThisTvMainData('isReal')             ;
        const TradingSymbol         =  this.getThisTvMainData('TradingSymbol')      ;
        const allPosition           =  this.getThisTvMainData('allPosition')        ;
        const gridNum               =  this.getThisTvMainData('gridNum')            ;
        const ifOrderWaiting        =  this.getThisTvMainData('ifOrderWaiting')     ;
        const minEnExPosition       =  this.getThisTvMainData('minEnExPosition')    ;
        const freeMargin            =  this.getThisTvMainData('freeMargin')         ;


        const S                     = {}                                            ;
        S.isReal                    = isReal                                        ;
        S.TradingSymbol             = TradingSymbol                                 ;
        S.allPosition               = ToStrictNumber(allPosition, 0)                ;
        S.gridNum                   = ToStrictNumber(gridNum, 0)                    ;
        S.ifOrderWaiting            = ifOrderWaiting                                ;
        S.waitingPosition           = ingOrderData?.ing_qty ?? 0                    ;
        S.allPositionWithWaiting    = S.allPosition + S.waitingPosition             ;

        try {
            S.thisLogs = thisLogs ;
            await CheckAllPosition(S) ;

            // 无仓位 无pending_orders 的情况
            if (S.allPosition               < minEnExPosition             &&
                S.allPositionWithWaiting    < minEnExPosition             &&
                S.brokerPosition            < 2 * minEnExPosition         ) { return true }

            const probableEachGridPosition = S.gridNum > 0 ? S.allPosition / S.gridNum : freeMargin * leverage / TradingSymbolPrice;

            // 有pending_orders 的情况
            if ( isStrictTrue(S.ifOrderWaiting)                                                          &&
                Math.abs(S.allPosition            - S.brokerPosition) > 1.5 * probableEachGridPosition   &&
                Math.abs(S.allPositionWithWaiting - S.brokerPosition) > 1.5 * probableEachGridPosition   ) { throw new Error('GS中记录的仓位与交易所实际仓位不符') }
            // 无pending_orders 的情况
            if (!isStrictTrue(S.ifOrderWaiting)                                                          &&
                Math.abs(S.allPosition            - S.brokerPosition) > 0.5 * probableEachGridPosition   &&
                Math.abs(S.allPositionWithWaiting - S.brokerPosition) > 0.5 * probableEachGridPosition   ) { throw new Error('GS中记录的仓位与交易所实际仓位不符') }
            return true ;
        } catch (e) { return this.returnRunningWellErrMessage('CheckAllPosition_withBroker()失败', e.message) }
    } ,

    /**
     * 判断可写入的新数据key
     * @param {String} key 
     * @returns 
     */
    isCanWriteAtt(key) {
        // 原型链毒素刚性黑名单（掐死原型污染攻击）
        const FORBIDDEN_KEYS = ['__proto__', 'constructor', 'prototype'] ;
        if (FORBIDDEN_KEYS.includes(key)) {return false}
        if (isStrictNumber (this[key])) {return true}
        if (isStrictBoolean(this[key])) {return true}
        if (isStrictString (this[key])) {return true}
        if (!Object.hasOwn (this, key)) {return true}
        return false ;
    } ,

    /**
     * 将新数据写入bot对象中 ; 
     * @param {Object} newData 需要写入的新数据, 需保证newData是clean状态
     * @returns true: 执行成功
     * @returns string: 失败返回具体熔断错误字符串
     */
    updateDataToBot(newData) {
        // 前置安全门禁与类型确权
        if (!isObjectOfKeyValue(newData)) {
            return 'incoming newData must be a valid plain object';
        }
        Object.keys(newData).forEach(key => {
            if (this.isCanWriteAtt(key)) {this[key] = this.getThisTvMainData(key)}
        }) ;
        return true ;
    } ,

    /**
     * 计算当价格变化多少的时候, 引起的 allFund 和 allCoin 会成为多少
     * @param {number} chgPct 价格变化的值, 例如-0.2 表示价格变化-20%, 要求: -2 < chgPct < 2
     * @returns 一个对象 {then_allFund, then_allCoin}
     */
    valueIfChg(chgPct) {
        const TradingSymbolPrice    =  this.getThisTvMainData('TradingSymbolPrice')    ;
        const BaseCoinPrice         =  this.getThisTvMainData('BaseCoinPrice')         ;
        const Aup2B                 =  this.getThisTvMainData('Aup2B')                 ;
        const Adn2B                 =  this.getThisTvMainData('Adn2B')                 ;
        const inFund                =  this.getThisTvMainData('inFund')                ;
        const inCoin                =  this.getThisTvMainData('inCoin')                ;
        const therePosition         =  this.getThisTvMainData('therePosition')         ;
        const allPosition           =  this.getThisTvMainData('allPosition')           ;
        const avgBuyPrice           =  this.getThisTvMainData('avgBuyPrice')           ;
        const netProfit             =  this.getThisTvMainData('netProfit')             ;

        if (!isStrictNumber(chgPct) || chgPct > 2 || chgPct < -2) {throw new Error('chgPct输入错误')}
        const then_Price        =  TradingSymbolPrice * (1+chgPct) ;
        const then_openProfit   =  therePosition ? allPosition * (then_Price - avgBuyPrice) : 0 ;
        const then_b_chgPct     =  (chgPct > 0 ? Aup2B : Adn2B) * chgPct ;
        const then_b_Price      =  BaseCoinPrice * (1+then_b_chgPct) ;
        const then_allFund      =  inCoin * then_b_Price + inFund + ToStrictNumber(netProfit, 0) + then_openProfit ;
        const then_allCoin      =  then_allFund / then_b_Price ;
        return {then_allFund, then_allCoin} ;
    } ,

    /**
     * 计算在当前仓位下, 如果allFund变化多少的时候, 标的价格应当变化多少, 才会导致allFund变化这个多
     * @param {number} toAllFund  例如, 历史最高allFund * -0.3 , 计算止损价
     * @param {number} findUPchgpctLimit 例如 0.1
     * @param {number} findDNchgpctLimit 例如 -1.1
     * @returns 会抛出错误
     * @returns number 计算出来的数值
     */
    chgPctIfVALUEFchg(toAllFund, findUPchgpctLimit = 0, findDNchgpctLimit = -1) {
        if (!isStrictNumber(toAllFund) || !isStrictNumber(findUPchgpctLimit) || !isStrictNumber(findDNchgpctLimit) || findUPchgpctLimit < 0 || findDNchgpctLimit > 0 ) {
            throw new Error('toAllFund, findUPchgpctLimit, findDNchgpctLimit 输入错误') ;
        } ;
        const upLimit_allFund = this.valueIfChg(findUPchgpctLimit).then_allFund ;
        const dnLimit_allFund = this.valueIfChg(findDNchgpctLimit).then_allFund ;

        const minchg = findUPchgpctLimit * findDNchgpctLimit > 0 ? MinABSnumber(findUPchgpctLimit, findDNchgpctLimit) : 0 ;

        let toFind              =  false    ;
        let find_directionUp    =  true     ;
        let find_bigger         =  true     ;

        if (toAllFund > this.allFund && upLimit_allFund < toAllFund && dnLimit_allFund < toAllFund) {return false} 
        if (toAllFund > this.allFund && upLimit_allFund > toAllFund && dnLimit_allFund > toAllFund) {return minchg} 
        if (toAllFund > this.allFund && upLimit_allFund > toAllFund && dnLimit_allFund < toAllFund) {
            toFind              =  true     ;
            find_directionUp    =  true     ;
            find_bigger         =  true     ;
        }
        if (toAllFund > this.allFund && upLimit_allFund < toAllFund && dnLimit_allFund > toAllFund) {
            toFind              =  true     ;
            find_directionUp    =  false    ;
            find_bigger         =  true     ;
        }

        if (toAllFund < this.allFund && upLimit_allFund > toAllFund && dnLimit_allFund > toAllFund) {return false} 
        if (toAllFund < this.allFund && upLimit_allFund < toAllFund && dnLimit_allFund < toAllFund) {return minchg} 
        if (toAllFund < this.allFund && upLimit_allFund > toAllFund && dnLimit_allFund < toAllFund) {
            toFind              =  true     ;
            find_directionUp    =  false    ;
            find_bigger         =  false    ;
        }
        if (toAllFund < this.allFund && upLimit_allFund < toAllFund && dnLimit_allFund > toAllFund) {
            toFind              =  true     ;
            find_directionUp    =  true     ;
            find_bigger         =  false    ;
        }

        let step = 0.01;

        if (toFind &&  find_directionUp &&  find_bigger) {
            let findchgpct = findDNchgpctLimit;
            while (findchgpct < findUPchgpctLimit && this.valueIfChg(findchgpct).then_allFund < toAllFund) { findchgpct += step }
            return findchgpct;
        }
        if (toFind && !find_directionUp &&  find_bigger) {
            let findchgpct = findUPchgpctLimit;
            while (findchgpct > findDNchgpctLimit && this.valueIfChg(findchgpct).then_allFund < toAllFund) { findchgpct -= step }
            return findchgpct;
        }

        if (toFind && !find_directionUp && !find_bigger) {
            let findchgpct = findUPchgpctLimit;
            while (findchgpct > findDNchgpctLimit && this.valueIfChg(findchgpct).then_allFund > toAllFund) { findchgpct -= step }
            return findchgpct;
        }
        if (toFind &&  find_directionUp && !find_bigger) {
            let findchgpct = findDNchgpctLimit;
            while (findchgpct < findUPchgpctLimit && this.valueIfChg(findchgpct).then_allFund > toAllFund) { findchgpct += step }
            return findchgpct;
        }

        throw new Error('chgPctIfVALUEFchg() 逻辑错误') ;

    } ,

    /**
     * 计算在当前仓位下, 如果allCoin变化多少的时候, 标的价格应当变化多少, 才会导致allCoin变化这个多
     * @param {number} toAllCoin  例如, 历史最高allCoin * -0.2 , 计算止损价
     * @param {number} findUPchgpctLimit 例如 0.1
     * @param {number} findDNchgpctLimit 例如 -1.1
     * @returns 会抛出错误
     * @returns number 计算出来的数值
     */
    chgPctIfVALUECchg(toAllCoin, findUPchgpctLimit = 0, findDNchgpctLimit = -1) {
        if (!isStrictNumber(toAllCoin) || !isStrictNumber(findUPchgpctLimit) || !isStrictNumber(findDNchgpctLimit) || findUPchgpctLimit < 0 || findDNchgpctLimit > 0 ) {
            throw new Error('toAllCoin, findUPchgpctLimit, findDNchgpctLimit 输入错误') ;
        } ;
        const upLimit_allCoin = this.valueIfChg(findUPchgpctLimit).then_allCoin ;
        const dnLimit_allCoin = this.valueIfChg(findDNchgpctLimit).then_allCoin ;

        const minchg = findUPchgpctLimit * findDNchgpctLimit > 0 ? MinABSnumber(findUPchgpctLimit, findDNchgpctLimit) : 0 ;

        let toFind              =  false    ;
        let find_directionUp    =  true     ;
        let find_bigger         =  true     ;

        if (toAllCoin > this.allCoin && upLimit_allCoin < toAllCoin && dnLimit_allCoin < toAllCoin) {return false} 
        if (toAllCoin > this.allCoin && upLimit_allCoin > toAllCoin && dnLimit_allCoin > toAllCoin) {return minchg} 
        if (toAllCoin > this.allCoin && upLimit_allCoin > toAllCoin && dnLimit_allCoin < toAllCoin) {
            toFind              =  true     ;
            find_directionUp    =  true     ;
            find_bigger         =  true     ;
        }
        if (toAllCoin > this.allCoin && upLimit_allCoin < toAllCoin && dnLimit_allCoin > toAllCoin) {
            toFind              =  true     ;
            find_directionUp    =  false    ;
            find_bigger         =  true     ;
        }

        if (toAllCoin < this.allCoin && upLimit_allCoin > toAllCoin && dnLimit_allCoin > toAllCoin) {return false} 
        if (toAllCoin < this.allCoin && upLimit_allCoin < toAllCoin && dnLimit_allCoin < toAllCoin) {return minchg} 
        if (toAllCoin < this.allCoin && upLimit_allCoin > toAllCoin && dnLimit_allCoin < toAllCoin) {
            toFind              =  true     ;
            find_directionUp    =  false    ;
            find_bigger         =  false    ;
        }
        if (toAllCoin < this.allCoin && upLimit_allCoin < toAllCoin && dnLimit_allCoin > toAllCoin) {
            toFind              =  true     ;
            find_directionUp    =  true     ;
            find_bigger         =  false    ;
        }

        let step = 0.01;

        if (toFind &&  find_directionUp &&  find_bigger) {
            let findchgpct = findDNchgpctLimit;
            while (findchgpct < findUPchgpctLimit && this.valueIfChg(findchgpct).then_allCoin < toAllCoin) { findchgpct += step }
            return findchgpct;
        }
        if (toFind && !find_directionUp &&  find_bigger) {
            let findchgpct = findUPchgpctLimit;
            while (findchgpct > findDNchgpctLimit && this.valueIfChg(findchgpct).then_allCoin < toAllCoin) { findchgpct -= step }
            return findchgpct;
        }

        if (toFind && !find_directionUp && !find_bigger) {
            let findchgpct = findUPchgpctLimit;
            while (findchgpct > findDNchgpctLimit && this.valueIfChg(findchgpct).then_allCoin > toAllCoin) { findchgpct -= step }
            return findchgpct;
        }
        if (toFind &&  find_directionUp && !find_bigger) {
            let findchgpct = findDNchgpctLimit;
            while (findchgpct < findUPchgpctLimit && this.valueIfChg(findchgpct).then_allCoin > toAllCoin) { findchgpct += step }
            return findchgpct;
        }

        throw new Error('chgPctIfVALUECchg() 逻辑错误') ;

    } ,

    /**
     * 计算stopPriceF
     * @returns NA: 表示永远不会触发stopPriceF
     * @returns number: 计算出的stopPriceF
     */
    getStopPriceF() {
        const TradingSymbolPrice = this.getThisTvMainData('TradingSymbolPrice')    ;
        const stopRate4F         = this.getThisTvMainData('stopRate4F')            ;
        const notStop4C          = this.getThisTvMainData('notStop4C')             ;
        const hghestFund         = this.getThisTvMainData('hghestFund')            ;
        const hghestCoin         = this.getThisTvMainData('hghestCoin')            ;

        const pct_stopF_stopF    = this.chgPctIfVALUEFchg(hghestFund * (1+stopRate4F), 0 , -1) ;
        const pct_stopF_notStopC = this.chgPctIfVALUECchg(hghestCoin * (1+notStop4C ), 0 , -1) ;
        if (!isStrictNumber(pct_stopF_stopF) || !isStrictNumber(pct_stopF_notStopC)) {return CV.NA}
        return TradingSymbolPrice * (1 + Math.min(pct_stopF_stopF, pct_stopF_notStopC)) ;
    } ,

    /**
     * 计算stopPriceC
     * @returns NA: 表示永远不会触发stopPriceC
     * @returns number: 计算出的stopPriceC
     */
    getStopPriceC() {
        const TradingSymbolPrice    = this.getThisTvMainData('TradingSymbolPrice')     ;
        const stopRate4C            = this.getThisTvMainData('stopRate4C')             ;
        const notStop4F             = this.getThisTvMainData('notStop4F')              ;
        const hghestFund            = this.getThisTvMainData('hghestFund')             ;
        const hghestCoin            = this.getThisTvMainData('hghestCoin')             ;

        const pct_stopC_stopC    = this.chgPctIfVALUECchg(hghestCoin * (1+stopRate4C) , 0 , -1) ;
        const pct_stopC_notStopF = this.chgPctIfVALUEFchg(hghestFund * (1+notStop4F ) , 0 , -1) ;
        if (!isStrictNumber(pct_stopC_stopC) || !isStrictNumber(pct_stopC_notStopF)) {return CV.NA}
        return TradingSymbolPrice * (1 + Math.min(pct_stopC_stopC, pct_stopC_notStopF)) ;
    } ,

    /**
     * 计算liquidatePrice
     * @returns NA: 表示永远不会触发liquidatePrice
     * @returns number: 计算出的liquidatePrice
     */
    getLiquidPrice() {
        const TradingSymbolPrice = this.getThisTvMainData('TradingSymbolPrice') ;

        const pct_liquid = this.chgPctIfVALUEFchg(0, 0, -1) ;
        if (!isStrictNumber(pct_liquid)){return CV.NA}
        return TradingSymbolPrice * (1 + pct_liquid) ;
    } ,

    CalcuBuySellLimit() {
        const timestamp                 = this.getThisTvMainData('timestamp')                   ;
        const TradingSymbolPrice        = this.getThisTvMainData('TradingSymbolPrice')          ;
        const StrategyOption            = this.getThisTvMainData('StrategyOption')              ;
        const inFund                    = this.getThisTvMainData('inFund')                      ;
        const inCoin                    = this.getThisTvMainData('inCoin')                      ;
        const leverage                  = this.getThisTvMainData('leverage')                    ;
        const waveUpChg                 = this.getThisTvMainData('waveUpChg')                   ;
        const waveDnChg                 = this.getThisTvMainData('waveDnChg')                   ;
        const roundHgh                  = this.getThisTvMainData('roundHgh')                    ;
        const roundLow                  = this.getThisTvMainData('roundLow')                    ;
        const smaHghLow                 = this.getThisTvMainData('smaHghLow')                   ;
        const mustSellProfitStep        = this.getThisTvMainData('mustSellProfitStep')          ;
        const BuyLongShort              = this.getThisTvMainData('BuyLongShort')                ;
        const inLong                    = this.getThisTvMainData('inLong')                      ;
        const inShort                   = this.getThisTvMainData('inShort')                     ;
        const difficultyCoefficient     = this.getThisTvMainData('difficultyCoefficient')       ;
        const BaseCoinPrice             = this.getThisTvMainData('BaseCoinPrice')               ;
        const BaseCoinHairCut           = this.getThisTvMainData('BaseCoinHairCut')             ;

        const mainData                  = this.getThisTvMainData('mainData')                    ;
        const realTradeTime             = this.getThisTvMainData('realTradeTime')               ;
        const realTradeTimeTo           = this.getThisTvMainData('realTradeTimeTo')             ;
        const minEnExPosition           = this.getThisTvMainData('minEnExPosition')             ;
        const basicLowToBuy             = this.getThisTvMainData('basicLowToBuy')               ;
        const basicHghToBuy             = this.getThisTvMainData('basicHghToBuy')               ;
        const basicLowToSell            = this.getThisTvMainData('basicLowToSell')              ;
        const notBuyCloseToRndHghStep   = this.getThisTvMainData('notBuyCloseToRndHghStep')     ;
        const notBuyCloseToRndLowStep   = this.getThisTvMainData('notBuyCloseToRndLowStep')     ;
        const cutTooHghPower            = this.getThisTvMainData('cutTooHghPower')              ;
        const closeToLiquid             = this.getThisTvMainData('closeToLiquid')               ;
        const ordersInterval            = this.getThisTvMainData('ordersInterval')              ;
        const MaxGrid                   = this.getThisTvMainData('MaxGrid')                     ;
        const ifOrderWaiting            = this.getThisTvMainData('ifOrderWaiting')              ;
        const gridNum                   = this.getThisTvMainData('gridNum')                     ;
        const therePosition             = this.getThisTvMainData('therePosition')               ;
        const lstTradeTime              = this.getThisTvMainData('lstTradeTime')                ;
        const hghBuyPriceUnclose        = this.getThisTvMainData('hghBuyPriceUnclose')          ;
        const lowBuyPriceUnclose        = this.getThisTvMainData('lowBuyPriceUnclose')          ;
        const hghPriceThisGridRound     = this.getThisTvMainData('hghPriceThisGridRound')       ;
        const allPosition               = this.getThisTvMainData('allPosition')                 ;
        const avgBuyPrice               = this.getThisTvMainData('avgBuyPrice')                 ;
        const netProfit                 = this.getThisTvMainData('netProfit')                   ;

        const stopRate4F                = this.getThisTvMainData('stopRate4F')                  ;
        const stopRate4C                = this.getThisTvMainData('stopRate4C')                  ;
        const notStop4F                 = this.getThisTvMainData('notStop4F')                   ;
        const notStop4C                 = this.getThisTvMainData('notStop4C')                   ;
       
        this.tradeOption_withWave  =  StrategyOption === TV_StrategyOption.onlyWave || StrategyOption === TV_StrategyOption.bothWaveGrid  ;
        this.tradeOption_withGrid  =  StrategyOption === TV_StrategyOption.onlyGrid || StrategyOption === TV_StrategyOption.bothWaveGrid  ;

        this.openProfit = isStrictTrue(therePosition) ? allPosition * (TradingSymbolPrice - avgBuyPrice) : CV.NA;
        this.allProfit = ToStrictNumber(netProfit, 0) + ToStrictNumber(this.openProfit, 0);
        this.usedMargin = isStrictTrue(therePosition) ? allPosition * TradingSymbolPrice / leverage : CV.NA;
        this.crtFund = inFund + ToStrictNumber(netProfit, 0) + ToStrictNumber(this.openProfit, 0);
        this.crtCoin = inCoin;
        this.freeMargin = this.crtFund + this.crtCoin * BaseCoinPrice * BaseCoinHairCut - ToStrictNumber(this.usedMargin, 0);
        this.allFund = this.crtFund + this.crtCoin * BaseCoinPrice;
        this.allCoin = this.crtFund / BaseCoinPrice + this.crtCoin;

        this.initialFund    = ToStrictNumber(mainData.initialFund  , this.allFund) ;
        this.hghestFund     = ToStrictNumber(mainData.hghestFund   , this.allFund) ;
        this.lowestFund     = ToStrictNumber(mainData.lowestFund   , this.allFund) ;
        this.initialCoin    = ToStrictNumber(mainData.initialCoin  , this.allCoin) ;
        this.hghestCoin     = ToStrictNumber(mainData.hghestCoin   , this.allCoin) ;
        this.lowestCoin     = ToStrictNumber(mainData.lowestCoin   , this.allCoin) ;
        this.toWriteHghLow  = this.toWriteHghLow ?? false ;
        if (this.allFund > this.hghestFund) { this.toWriteHghLow = true; this.hghestFund = this.allFund; AddSetMessage(this.alertMessageSet, "↑ new hghestFund"); }
        if (this.allFund < this.lowestFund) { this.toWriteHghLow = true; this.lowestFund = this.allFund; AddSetMessage(this.alertMessageSet, "↓ new lowestFund"); }
        if (this.allCoin > this.hghestCoin) { this.toWriteHghLow = true; this.hghestCoin = this.allCoin; AddSetMessage(this.alertMessageSet, "↑ new hghestCoin"); }
        if (this.allCoin < this.lowestCoin) { this.toWriteHghLow = true; this.lowestCoin = this.allCoin; AddSetMessage(this.alertMessageSet, "↓ new lowestCoin"); }

        if (this.toWriteHghLow) {
            this.initiated              = isStrictTrue  (mainData.initiated) ;
            this.initiateTime           = ToStrictNumber(mainData.initiateTime             ,timestamp              ) ;
            this.inTradingSymbolPrice   = ToStrictNumber(mainData.inTradingSymbolPrice     , TradingSymbolPrice    ) ;
            this.inBaseCoinPrice        = ToStrictNumber(mainData.inBaseCoinPrice          , BaseCoinPrice         ) ;
        }

        // [this.liquidatePrice, this.stopPriceC, this.stopPriceF] = this.GetLiquidateStopPrice();
        this.liquidatePrice = isStrictTrue(therePosition) ? this.getLiquidPrice() : CV.NA ;
        this.stopPriceC     = isStrictTrue(therePosition) ? this.getStopPriceC()  : CV.NA ;
        this.stopPriceF     = isStrictTrue(therePosition) ? this.getStopPriceF()  : CV.NA ;

        // 账户状态更新
        this.accStatus = 'Normal';
        this.toStop    =  false ;
        this.toLiquid  =  false ;
        if (this.allFund < 0.01 * this.hghestFund             || this.allCoin < 0.01 * this.hghestCoin            ) { this.accStatus = 'liquidated'     ; this.toLiquid = true ; }
        if (this.allCoin < (1 + stopRate4C) * this.hghestCoin && this.allFund < (1 + notStop4F) * this.hghestFund ) { this.accStatus = 'stopC'          ; this.toStop   = true ; }
        if (this.allFund < (1 + stopRate4F) * this.hghestFund && this.allCoin < (1 + notStop4C) * this.hghestCoin ) { this.accStatus = 'stopF'          ; this.toStop   = true ; }
        if (this.allCoin < (1 + stopRate4C) * this.hghestCoin && this.allFund < (1 + stopRate4F) * this.hghestFund) { this.accStatus = 'stopCF'         ; this.toStop   = true ; }
        ///////////////////////////////////////////////////////////////////////////
        ///////////////////////////////////////////////////////////////////////////


        // 计算边界
        const closeToRndHgh = roundHgh / Math.pow(1 + waveUpChg, notBuyCloseToRndHghStep);
        const closeToRndLow = roundLow / Math.pow(1 + waveDnChg, notBuyCloseToRndLowStep);

        const difficultyPower = difficultyCoefficient + 1                   ; // 实际上每次运行都会得到同样的值
        const gridMaxPowerDiv = Math.pow(MaxGrid, difficultyCoefficient)    ; // 实际上每次运行都会得到同样的值
        this.enDifficulty  = difficultyCoefficient < 0 ? 0 : Math.pow(gridNum+1, difficultyPower)/gridMaxPowerDiv                   ;
        this.exDifficulty  = difficultyCoefficient < 0 ? 0 : Math.pow(MaxGrid+1-gridNum, difficultyPower)/gridMaxPowerDiv/MaxGrid   ;
        this.hghPriceThisGridRound = hghPriceThisGridRound;
        if (!isStrictNumber(this.hghPriceThisGridRound) &&  isStrictNumber(hghBuyPriceUnclose)) { this.hghPriceThisGridRound = hghBuyPriceUnclose / (1+waveDnChg) }
        if (!isStrictNumber(this.hghPriceThisGridRound) || !isStrictNumber(hghBuyPriceUnclose)) { this.hghPriceThisGridRound = roundHgh }
        let enDifficultyBuyPrice   = ToStrictNumber(lowBuyPriceUnclose, roundHgh) * (1+waveDnChg) ;
        let exDifficultySellPrice  = ToStrictNumber(lowBuyPriceUnclose, roundLow) * (1+waveUpChg) ;
        if (isStrictTrue(this.tradeOption_withGrid)) {
            enDifficultyBuyPrice = Math.min(this.hghPriceThisGridRound * Math.pow(1 + waveDnChg, this.enDifficulty), enDifficultyBuyPrice) ;
        }

        this.lowToBuy = Math.max(basicLowToBuy, closeToRndLow);
        this.hghToBuy = Math.min(basicHghToBuy, closeToRndHgh, enDifficultyBuyPrice);
        this.lowToSell = Math.max(basicLowToSell, exDifficultySellPrice);

        this.cutTooHighBuyPrice = CV.NA ;
        if (therePosition) {
            this.cutTooHighBuyPrice = Math.min(
                hghBuyPriceUnclose / smaHghLow ,
                hghBuyPriceUnclose / Math.pow(1 + waveUpChg, cutTooHghPower)
            ) ;
        }

        this.cutToPreventLiqPrice = isStrictNumber(this.liquidatePrice) && this.liquidatePrice > 0 ? this.liquidatePrice / (1 + closeToLiquid) : CV.NA ;

        this.mustSellProfitPrice = ToStrictNumber(Math.pow(1 + waveUpChg, mustSellProfitStep) * lowBuyPriceUnclose, CV.NA);

        this.inTradingTime = timestamp > realTradeTime && timestamp < realTradeTimeTo;

        this.canBuyLongShort = false ;
        if (BuyLongShort === TV_BuyLongShort.InLong  && isStrictTrue(inLong)  ) {this.canBuyLongShort = true}
        if (BuyLongShort === TV_BuyLongShort.InShort && isStrictTrue(inShort) ) {this.canBuyLongShort = true}
        if (BuyLongShort === TV_BuyLongShort.AllTime )                          {this.canBuyLongShort = true}

        // 判断严格地不能买卖条件
        this.canBuy         = true  ;
        this.cantBuyReason  = ""    ;
        this.canSell        = true  ;
        this.cantSellReason = ""    ;

        if (!this.inTradingTime) {
            this.canBuy = false;
            this.canSell = false;
            this.cantBuyReason = AddMessage(this.cantBuyReason, 'cantBuy: ' + 'not in trading time');
            this.cantSellReason = AddMessage(this.cantSellReason, 'cantSell: ' + 'not in trading time');
        }

        if (timestamp - lstTradeTime < ordersInterval * 60000) {
            this.canBuy = false;
            this.canSell = false;
            this.cantBuyReason = AddMessage(this.cantBuyReason, 'cantBuy: ' + 'there order just done, wait some time');
            this.cantSellReason = AddMessage(this.cantSellReason, 'cantSell: ' + 'there order just done, wait some time');
        }

        if (ifOrderWaiting) {
            this.canBuy = false;
            this.canSell = false;
            this.cantBuyReason = AddMessage(this.cantBuyReason, 'cantBuy: ' + 'there order waiting');
            this.cantSellReason = AddMessage(this.cantSellReason, 'cantSell: ' + 'there order waiting');
        }

        if (Number(gridNum) >= Number(MaxGrid)) {
            this.canBuy = false;
            this.cantBuyReason = AddMessage(this.cantBuyReason, 'cantBuy: ' + "gridNum >= MaxGrid");
        }

        if (!this.canBuyLongShort) {
            this.canBuy = false;
            this.cantBuyReason = AddMessage(this.cantBuyReason, 'cantBuy: ' + "canBuyLongShort is false");
        }

        if (this.freeMargin / (MaxGrid - gridNum) < 1.1 * minEnExPosition * TradingSymbolPrice / leverage) {
            this.canBuy = false;
            this.cantBuyReason = AddMessage(this.cantBuyReason, 'cantBuy: ' + 'Not enough freeMargin');
        }

        if (!isStrictTrue(therePosition)) {
            this.canSell = false;
            this.cantSellReason = AddMessage(this.cantSellReason, 'cantSell: ' + 'No position to sell');
        }

        AddSetMessage(this.alertMessageSet, this.cantBuyReason);
        AddSetMessage(this.alertMessageSet, this.cantSellReason);
    } ,

    /**
     * 检查fundfee
     * @param 调用前必须保证已更新过 Get_gsData()
     * @returns 因为有try/catch 不会抛错
     * @returns true: 表示收取fundFee并写入成功, 或者不需要检查fundfee并成功退出
     * @returns String: 具体的出错信息
     */
    async ToCheckFundFee() {
        try {
            const thisLogs              = this.getThisTvMainData('thisLogs')            ;
            const tvData                = this.getThisTvMainData('tvData')              ;
            const timestamp             = this.getThisTvMainData('timestamp')           ;
            const TradingSymbol         = this.getThisTvMainData('TradingSymbol')       ;
            const BaseCoinPrice         = this.getThisTvMainData('BaseCoinPrice')       ;
            const spreadsheetID         = this.getThisTvMainData('spreadsheetID')       ;
            const mainData              = this.getThisTvMainData('mainData')            ;
            const isReal                = this.getThisTvMainData('isReal')              ;
            const tradeHistoryTitleA    = this.getThisTvMainData('tradeHistoryTitleA')  ; 
            const toGCPData             = this.getThisTvMainData('toGCPData')           ;
            const lstFundTime           = this.getThisTvMainData('lstFundTime')         ;
            const avgBuyPrice           = this.getThisTvMainData('avgBuyPrice')         ;
            const allFundFee            = this.getThisTvMainData('allFundFee')          ;
            const inCoin                = this.getThisTvMainData('inCoin')              ;
            const inFund                = this.getThisTvMainData('inFund')              ;

            const tradeHistoryRange     = toGCPData.tradeHistoryRange  ;

            let toCheckFundFee = false;
            if (isStrictNumber(lstFundTime)) {
                const lstRound = Math.floor(lstFundTime / 28800000); // 8 * 60 * 60 * 1000
                const thisRound = Math.floor(timestamp / 28800000);
                toCheckFundFee = lstRound === thisRound ? false : true;
            } else { toCheckFundFee = true }

            if (isStrictFalse(toCheckFundFee)) {
                this.thereNewFundFee    = false;
                this.newFundFee         = 0;
                this.newAllFundFee      = ToStrictNumber(allFundFee, 0);
                this.lstFundTime        = lstFundTime;
                return true;
            }

            const fund = {}  ;
            fund.orderID          = 'F-' + GetTimeStringWithOffset(8, 28800000 * Math.floor(timestamp / 28800000))  ;
            fund.orderTimestamp   = Date.now()                                                                      ;
            fund.orderDate        = GetTimeStringWithOffset(8, fund.orderTimestamp)                                 ;
            fund.buysell          = CV.order_FUND                                                                   ;
            fund.avgBuyPrice      = avgBuyPrice                                                                     ;
            fund.reason           = "FundFee"                                                                       ;
            fund.orderStatus      = CV.order_pending                                                                ;
            fund.lst_allFundFee   = ToStrictNumber(allFundFee     , 0                       )                       ;
            fund.inCoin           = ToStrictNumber(inCoin         , 0                       )                       ;
            fund.inFund           = ToStrictNumber(inFund         , 0                       )                       ;
            fund.BaseCoinPrice    = ToStrictNumber(BaseCoinPrice  , mainData.BaseCoinPrice  )                       ;
            fund.isReal           = isReal                                                                          ;
            fund.TradingSymbol    = TradingSymbol                                                                   ;
            fund.spreadsheetID    = spreadsheetID                                                                   ;

            thisLogs.AddNewLogLine('ToCheckFundFee()') ;
            fund.thisLogs = thisLogs ;
            await CheckFundFee(fund);
            if (!fund.respOK) {throw new Error('交易所返回数据不正确')}

            this.freeMargin += fund.fundFee ;

            // const newFundHistoryA = tradeHistoryTitleA.map(v => isStrictNumber(fund[v]) ? fund[v] : (fund[v] || CV.NA));
            // this.batchUpdateList.push(makeRequestBodyArrayofBatchUpdate_append({ sheetID: this.sheetsID[tradeHistoryRange.split('!')[0]], values: [newFundHistoryA] }));

            this.thereNewFundFee    = true ;
            this.newFundFee         = fund.fundFee ;
            this.newAllFundFee      = ToStrictNumber(allFundFee, 0) + fund.fundFee;
            this.lstFundTime        = timestamp;
            AddSetMessage(this.alertMessageSet, `New fund fee: ${fund.fundFee}`)  ;
            this.toSendEmail = true ;

            return true;
        } catch (e) { return this.returnRunningWellErrMessage('ToCheckFundFee()失败', e.message) }

    } ,

    /**
     * 判断是否要发出卖单, 并实际下单
     * @returns 因为有try/catch, 不会抛出错误
     * @returns true: 执行完毕, 可能卖出, 也可能不卖出, 只是整个流程没有遇到问题
     * @returns string: 执行错误信息
    */
    async ToSell() {
        if (!isStrictTrue(this.canSell)) {
            if (!this.thereCommandFromGS || isStrictFalse(this.commandData.toSell) ) {return true}
            if (this.thereCommandFromGS && isStrictTrue(this.commandData.toSell) && this.ifOrderWaiting) {
                AddSetMessage(this.alertMessageSet, 'Get toSell signal from GS, but there order waiting, ignore this toSell');
                return true;
            }
            if (this.thereCommandFromGS && isStrictTrue(this.commandData.toSell) && !isStrictTrue(this.therePosition)) {
                AddSetMessage(this.alertMessageSet, 'Get toSell signal from GS, but no position to sell, ignore this toSell');
                return true;
            }
        }

        try {
            const thisLogs              =  this.getThisTvMainData('thisLogs')              ;
            const tvData                =  this.getThisTvMainData('tvData')                ;
            const botNumber             =  this.getThisTvMainData('botNumber')             ;
            const timestamp             =  this.getThisTvMainData('timestamp')             ;
            const TradingSymbolPrice    =  this.getThisTvMainData('TradingSymbolPrice')    ;
            const tradeOption_withWave  =  this.getThisTvMainData('tradeOption_withWave')  ;
            const tradeOption_withGrid  =  this.getThisTvMainData('tradeOption_withGrid')  ;
            const waveUpChg             =  this.getThisTvMainData('waveUpChg')             ;
            const targetHgh             =  this.getThisTvMainData('targetHgh')             ;
            const TradingSymbol         =  this.getThisTvMainData('TradingSymbol')         ;
            const isReal                =  this.getThisTvMainData('isReal')                ;
            const MaxGrid               =  this.getThisTvMainData('MaxGrid')               ;
            const tradeFeeRate          =  this.getThisTvMainData('tradeFeeRate')          ;
            const minEnExPosition       =  this.getThisTvMainData('minEnExPosition')       ;
            const mustSellProfitStep    =  this.getThisTvMainData('mustSellProfitStep')    ;
            const lowBuyPriceUnclose    =  this.getThisTvMainData('lowBuyPriceUnclose')    ;
            const avgBuyPriceUnclose    =  this.getThisTvMainData('avgBuyPriceUnclose')    ;
            const lowBuySerialUnclose   =  this.getThisTvMainData('lowBuySerialUnclose')   ;
            const hghBuySerialUnclose   =  this.getThisTvMainData('hghBuySerialUnclose')   ;
            const alreadyTouchHgh       =  this.getThisTvMainData('alreadyTouchHgh')       ;
            const markTouchTargetHgh    =  this.getThisTvMainData('markTouchTargetHgh')    ;
            
            const uncloseOrdersA2d      =  this.getThisTvMainData('uncloseOrdersA2d')      ;
            const uncloseOrdersTitleA   =  this.getThisTvMainData('uncloseOrdersTitleA')   ;
            const ingOrderTitleA        =  this.getThisTvMainData('ingOrderTitleA')        ;
            const toGCPData             =  this.getThisTvMainData('toGCPData')             ;
            const lstRcdTargetHgh       =  this.getThisTvMainData('lstRcdTargetHgh')       ;

            const ingOrderLine          =  toGCPData.ingOrderLine    ;

            let toSell = false;
            let toSellOrderA;
            const S = {};

            const idx_serial        = uncloseOrdersTitleA.indexOf('serial')         ;
            const idx_confirmPrice  = uncloseOrdersTitleA.indexOf('confirmPrice')   ;
            const idx_qty           = uncloseOrdersTitleA.indexOf('qty')            ;

            const inNormalSellRegion = TradingSymbolPrice > this.lowToSell;
            if (!isStrictTrue(inNormalSellRegion)) { AddSetMessage(this.alertMessageSet, 'cantSell: not inNormalSellRegion') }

            // withGrid
            if (isStrictFalse(toSell) && tradeOption_withGrid && inNormalSellRegion && (TradingSymbolPrice > (1 + tradeFeeRate) * lowBuyPriceUnclose)) {
                toSell = true;
                toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(lowBuySerialUnclose));
                S.ing_orderPrice = Math.max(this.lowToSell, TradingSymbolPrice) ;
                S.ing_orderType  = CV.order_T_LMT ;
                S.ing_reason = 'Grid: inNormalSellRegion';
            }

            // touch targetHgh
            if (isStrictFalse(toSell) && tradeOption_withWave && inNormalSellRegion && (TradingSymbolPrice > (1 + tradeFeeRate) * lowBuyPriceUnclose) && markTouchTargetHgh && TradingSymbolPrice > lstRcdTargetHgh) {
                this.thereUnuseTargetHghTouch   = false;
                toSell = true;
                toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(lowBuySerialUnclose));
                S.ing_orderPrice = Math.max(this.lstRcdTargetHgh, TradingSymbolPrice);
                S.ing_orderType  = CV.order_T_LMT ;
                S.ing_reason = 'touchTargetHgh';
            }

            // touch thereUnuseTargetHghTouch
            if (isStrictFalse(toSell) && tradeOption_withWave && inNormalSellRegion && (TradingSymbolPrice > (1 + tradeFeeRate) * lowBuyPriceUnclose) && this.thereUnuseTargetHghTouch && TradingSymbolPrice > lstRcdTargetHgh) {
                this.thereUnuseTargetHghTouch   = false;
                toSell = true;
                toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(lowBuySerialUnclose));
                S.ing_orderPrice = Math.max(this.lstRcdTargetHgh, TradingSymbolPrice);
                S.ing_orderType  = CV.order_T_LMT ;
                S.ing_reason = 'thereUnuseTargetHghTouch';
            }

            // mustSellProfitStep
            if (isStrictFalse(toSell) && TradingSymbolPrice > this.mustSellProfitPrice) {
                toSell = true;
                toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(lowBuySerialUnclose));
                S.ing_orderPrice = TradingSymbolPrice ;
                S.ing_orderType  = CV.order_T_LMT ;
                S.ing_reason = 'must sell Profit';
            }
            // cut too high buy order
            if (isStrictFalse(toSell) && TradingSymbolPrice < this.cutTooHighBuyPrice) {
                toSell = true;
                toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(hghBuySerialUnclose));
                S.ing_orderPrice = CV.NA;
                S.ing_orderType = CV.order_T_MKT; 
                S.ing_reason = 'cut too hgh buy order';
            }
            // cut due to stop Loss
            if (isStrictFalse(toSell) && this.toStop) {
                toSell = true;
                toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(hghBuySerialUnclose));
                S.ing_orderPrice = CV.NA;
                S.ing_orderType = CV.order_T_MKT; 
                S.ing_reason = 'cut due to ' + this.accStatus;
            }

            // // cut to prevent liquidate
            // if (isStrictFalse(toSell) && TradingSymbolPrice < this.cutToPreventLiqPrice) {
            //     toSell = true;
            //     toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(hghBuySerialUnclose));
            //     S.ing_orderPrice = 0;
            //     S.ing_orderType = CV.order_T_MKT; 
            //     S.ing_reason = 'cut to prevent liquidate';
            // }

            if (isStrictFalse(toSell) && this.thereCommandFromGS && isStrictTrue(this.commandData.toSell)) {
                AddSetMessage(this.alertMessageSet, 'Get toSell signal from GS') ;
                toSell = true;
                toSellOrderA = uncloseOrdersA2d.find(v => String(v[idx_serial]) === String(lowBuySerialUnclose));
                S.ing_orderPrice = this.commandData.price;
                S.ing_orderType  = this.commandData.orderType ;
                if (S.ing_orderType === CV.order_T_MKT) {S.ing_orderPrice = CV.NA}
                S.ing_reason = 'toSell from GS';
            }

            if (isStrictFalse(toSell)) { return true }

            const r_gslock = await this.gslock_waitOK() ;
            if (!isStrictTrue(r_gslock)) { throw new Error(ToStrictString(r_gslock)) }

            S.ing_orderID           = 'S-' + GetTimeStringWithOffset(8, timestamp)                  ;
            S.ing_orderTimestamp    = Date.now()                                                    ;
            S.ing_orderDate         = GetTimeStringWithOffset(8, S.ing_orderTimestamp)              ;
            S.ing_serial            = -1 * toSellOrderA[idx_serial]                                 ;
            S.ing_buysell           = CV.order_SELL                                                 ;
            S.ing_triggerPrice      = TradingSymbolPrice                                            ;
            S.ing_boughtPrice       = toSellOrderA[idx_confirmPrice]                                ;
            S.ing_qty               = -1 * toSellOrderA[idx_qty]                                    ;
            S.ing_orderStatus       = CV.order_pending                                              ;
            S.isReal                = isReal                                                        ;
            S.TradingSymbol         = TradingSymbol                                                 ;
            S.spreadsheetID         = this.spreadsheetID                                            ;
            S.ing_orderPrice        = (S.ing_orderType === CV.order_T_MKT || !isStrictNumber(S.ing_orderPrice) ) ? S.ing_orderPrice : NumberToSameDecimals(S.ing_orderPrice, TradingSymbolPrice) ;
            S.ing_qty               = NumberToSameDecimals(S.ing_qty, minEnExPosition)              ;

            thisLogs.AddNewLogLine('ToSell()') ;
            S.thisLogs = thisLogs ;
            await SendOrderToBroker(S);
            if (!S.respOK) {throw new Error('交易所返回数据不正确')}
            // 对于实际交易所中的orderID, 交易所可能会返回, 他们自己的orderID格式

            const new_ingOrderLineA = ingOrderTitleA.map(v => isStrictNumber(S[v]) ? S[v] : (S[v] || CV.NA));

            this.ifOrderWaiting             =  true ;
            this.ingOrderData               =  S    ;

            this.batchUpdateList.push(...makeRequestBodyArrayofBatchUpdate_clearUpdate({
                sheetID: this.sheetsID[ingOrderLine.split('!')[0]],
                range: ingOrderLine,
                values: [new_ingOrderLineA]
            }));

            AddSetMessage(this.alertMessageSet, "New sell order, waiting confirmed");
            AddSetMessage(this.alertMessageSet, `sellReason: ${S.ing_reason}`);
            this.toSendEmail = true ;

            const newWebLine = `${botNumber} ${S.ing_orderDate} -> new sell, orderPrice: ${S.ing_orderPrice}, qty: ${S.ing_qty}, sellReason: ${S.ing_reason}, id: ${S.ing_orderID}` ;
            ToWeb_AddNewLine({type: 'trade', message: newWebLine});

            this.canBuy = false;
            AddSetMessage(this.alertMessageSet, 'cantBuy: just a new sellOrder sent');

            return true;
        } catch (e) { return this.returnRunningWellErrMessage('ToSell()失败', e.message) }

    } ,

    /**
     * 判断是否要发出买单, 并实际下单
     * @returns 因为有try/catch, 不会抛出错误
     * @returns true: 执行完毕, 可能执行买入, 也可能不执行, 只是整个流程没有遇到问题
     * @returns string: 执行错误信息
    */
    async ToBuy() {
        if (!isStrictTrue(this.canBuy)) {
            if (!this.thereCommandFromGS || isStrictFalse(this.commandData.toBuy)) { return true }
            if (this.thereCommandFromGS && isStrictTrue(this.commandData.toBuy) && this.ifOrderWaiting) {
                AddSetMessage(this.alertMessageSet, 'Get toBuy signal from GS, but there order waiting, ignore this toBuy');
                return true;
            }
            if (this.thereCommandFromGS && isStrictTrue(this.commandData.toBuy) && Number(this.gridNum) >= Number(this.MaxGrid)) {
                AddSetMessage(this.alertMessageSet, 'Get toBuy signal from GS, but gridNum >= MaxGrid, ignore this toBuy');
                return true;
            }
        }

        try {
            const thisLogs              =  this.getThisTvMainData('thisLogs')             ;
            const tvData                =  this.getThisTvMainData('tvData')               ;
            const botNumber             =  this.getThisTvMainData('botNumber')            ;
            const timestamp             =  this.getThisTvMainData('timestamp')            ;
            const TradingSymbolPrice    =  this.getThisTvMainData('TradingSymbolPrice')   ;
            const tradeOption_withWave  =  this.getThisTvMainData('tradeOption_withWave') ;
            const tradeOption_withGrid  =  this.getThisTvMainData('tradeOption_withGrid') ;
            const waveUpChg             =  this.getThisTvMainData('waveUpChg')            ;
            const roundHgh              =  this.getThisTvMainData('roundHgh')             ;
            const roundLow              =  this.getThisTvMainData('roundLow')             ;
            const inLong                =  this.getThisTvMainData('inLong')               ;
            const targetLow             =  this.getThisTvMainData('targetLow')            ;
            const alreadyTouchLow       =  this.getThisTvMainData('alreadyTouchLow')      ;

            const TradingSymbol         =  this.getThisTvMainData('TradingSymbol')        ;
            const isReal                =  this.getThisTvMainData('isReal')               ;
            const minEnExPosition       =  this.getThisTvMainData('minEnExPosition')      ;
            const tradeFeeRate          =  this.getThisTvMainData('tradeFeeRate')         ;
            const leverage              =  this.getThisTvMainData('leverage')             ;
            const mustSellProfitStep    =  this.getThisTvMainData('mustSellProfitStep')   ;
            const MaxGrid               =  this.getThisTvMainData('MaxGrid')              ;
            const gridNum               =  this.getThisTvMainData('gridNum')              ;
            const hghBuyPriceUnclose    =  this.getThisTvMainData('hghBuyPriceUnclose')   ;
            const lowBuyPriceUnclose    =  this.getThisTvMainData('lowBuyPriceUnclose')   ;
            const avgBuyPriceUnclose    =  this.getThisTvMainData('avgBuyPriceUnclose')   ;
            const lstBuySerial          =  this.getThisTvMainData('lstBuySerial')         ;
            const lowBuySerialUnclose   =  this.getThisTvMainData('lowBuySerialUnclose')  ;
            const hghBuySerialUnclose   =  this.getThisTvMainData('hghBuySerialUnclose')  ;
            const markTouchTargetLow    =  this.getThisTvMainData('markTouchTargetLow')   ;
            
            const uncloseOrdersA2d      =  this.getThisTvMainData('uncloseOrdersA2d')     ;
            const uncloseOrdersTitleA   =  this.getThisTvMainData('uncloseOrdersTitleA')  ;
            const ingOrderTitleA        =  this.getThisTvMainData('ingOrderTitleA')       ;
            const toGCPData             =  this.getThisTvMainData('toGCPData')            ;
            const lstRcdTargetLow       =  this.getThisTvMainData('lstRcdTargetLow')      ;

            const ingOrderLine          =  toGCPData.ingOrderLine   ;

            let toBuy = false;
            const S = {};

            const inNormalBuyRegion = TradingSymbolPrice > this.lowToBuy && TradingSymbolPrice < this.hghToBuy;
            if (!isStrictTrue(inNormalBuyRegion)) { AddSetMessage(this.alertMessageSet, 'cantBuy: not inNormalBuyRegion') }

            // withGrid
            if (isStrictFalse(toBuy) && tradeOption_withGrid && inNormalBuyRegion) {
                toBuy = true;
                S.ing_orderPrice = Math.min(this.hghToBuy, TradingSymbolPrice)  ;
                S.ing_orderType = CV.order_T_LMT;
                S.ing_reason = 'Grid: inNormalBuyRegion';
            }

            // touchTargetLow
            if (isStrictFalse(toBuy) && tradeOption_withWave && inNormalBuyRegion && markTouchTargetLow) {
                this.thereUnuseTargetLowTouch  =  false ;
                toBuy = true;
                S.ing_orderPrice = Math.min(lstRcdTargetLow, TradingSymbolPrice) ;
                S.ing_orderType = CV.order_T_LMT;
                S.ing_reason = 'touchTargetLow';
            }
            // thereUnuseTargetLowTouch
            if (isStrictFalse(toBuy) && tradeOption_withWave && inNormalBuyRegion && this.thereUnuseTargetLowTouch && TradingSymbolPrice < lstRcdTargetLow) {
                this.thereUnuseTargetLowTouch  =  false ;
                toBuy = true;
                S.ing_orderPrice = Math.min(lstRcdTargetLow, TradingSymbolPrice) ;
                S.ing_orderType = CV.order_T_LMT;
                S.ing_reason = 'thereUnuseTargetLowTouch';
            }

            if (isStrictFalse(toBuy) && this.thereCommandFromGS && isStrictTrue(this.commandData.toBuy)) {
                AddSetMessage(this.alertMessageSet, 'Get toBuy signal from GS');
                toBuy = true;
                S.ing_orderPrice = this.commandData.price;
                S.ing_orderType = this.commandData.orderType;
                if (S.ing_orderType === CV.order_T_MKT) { S.ing_orderPrice = CV.NA }
                S.ing_reason = 'toBuy from GS';
            }

            if (isStrictFalse(toBuy)) { return true }

            const r_gslock = await this.gslock_waitOK() ;
            if (!isStrictTrue(r_gslock)) { throw new Error(ToStrictString(r_gslock)) }

            S.ing_orderID           = 'B-' + GetTimeStringWithOffset(8, timestamp)          ;
            S.ing_orderTimestamp    = Date.now()                                            ;
            S.ing_orderDate         = GetTimeStringWithOffset(8, S.ing_orderTimestamp)      ;
            S.ing_serial            = ToStrictNumber(lstBuySerial, 0) + 1                   ;
            S.ing_buysell           = CV.order_BUY                                          ;
            S.ing_triggerPrice      = TradingSymbolPrice                                    ;
            S.ing_orderType         = S.ing_orderType || CV.order_T_LMT                     ;
            S.ing_orderStatus       = CV.order_pending                                      ;
            S.isReal                = isReal                                                ;
            S.TradingSymbol         = TradingSymbol                                         ;
            S.spreadsheetID         = this.spreadsheetID                                    ;
            S.calcuQtyPrice = (S.ing_orderType === CV.order_T_MKT || !isStrictNumber(S.ing_orderPrice) ) ? TradingSymbolPrice : S.ing_orderPrice ;
            S.ing_qty               = minEnExPosition * Math.max(1, Math.floor(this.freeMargin * leverage / S.calcuQtyPrice / minEnExPosition / (MaxGrid - gridNum)))     ;
            S.ing_orderPrice        = (S.ing_orderType === CV.order_T_MKT || !isStrictNumber(S.ing_orderPrice) ) ? S.ing_orderPrice : NumberToSameDecimals(S.ing_orderPrice, TradingSymbolPrice) ;
            S.ing_qty               = NumberToSameDecimals(S.ing_qty, minEnExPosition) ;

            thisLogs.AddNewLogLine('ToBuy()') ;
            S.thisLogs = thisLogs ;
            await SendOrderToBroker(S);
            if (!S.respOK) { throw new Error('交易所返回数据不正确') }
            // 对于实际交易所中的orderID, 交易所可能会返回, 他们自己的orderID格式

            const new_ingOrderLineA = ingOrderTitleA.map(v => isStrictNumber(S[v]) ? S[v] : (S[v] || CV.NA));

            this.ifOrderWaiting             =  true ;
            this.ingOrderData               =  S    ;

            this.batchUpdateList.push(...makeRequestBodyArrayofBatchUpdate_clearUpdate({
                sheetID: this.sheetsID[ingOrderLine.split('!')[0]],
                range: ingOrderLine,
                values: [new_ingOrderLineA]
            }));

            AddSetMessage(this.alertMessageSet, "New buy order: waiting confirmed");
            AddSetMessage(this.alertMessageSet, `buyReason: ${S.ing_reason}`);
            this.toSendEmail = true ;

            const newWebLine = `${botNumber} ${S.ing_orderDate} -> new buy , orderPrice: ${S.ing_orderPrice}, qty: ${S.ing_qty}, buyReason: ${S.ing_reason}, id: ${S.ing_orderID}` ;
            ToWeb_AddNewLine({type: 'trade', message: newWebLine});

            this.canSell = false;
            AddSetMessage(this.alertMessageSet, 'cantSell: just a new buyOrder sent');

            return true;

        } catch (e) { return this.returnRunningWellErrMessage('ToBuy()失败', e.message) }
    } ,

    /**
     * 判断waiting 订单状态
     * @returns 因为有try/catch, 不会抛错
     * @returns true: 检查成功, 只表示检查过程无误, 可能没有需要检查的订单, 也可能是有订单但没有成交, 也可能是有成交并成功写入
     * @returns string: 具体的出错信息
     */
    async ToCheckWaitingOrder() {
        try {
            const thisLogs              =  this.getThisTvMainData('thisLogs')               ;
            const spreadsheetID         =  this.getThisTvMainData('spreadsheetID')          ;

            const tvData                =  this.getThisTvMainData('tvData')                 ;
            const botNumber             =  this.getThisTvMainData('botNumber')              ;
            const timestamp             =  this.getThisTvMainData('timestamp')              ;
            const TradingSymbol         =  this.getThisTvMainData('TradingSymbol')          ;
            const TradingSymbolPrice    =  this.getThisTvMainData('TradingSymbolPrice')     ;
            const BaseCoinPrice         =  this.getThisTvMainData('BaseCoinPrice')          ;
            const waveUpChg             =  this.getThisTvMainData('waveUpChg')              ;
            const waveDnChg             =  this.getThisTvMainData('waveDnChg')              ;

            const mainData              =  this.getThisTvMainData('mainData')               ;
            const isReal                =  this.getThisTvMainData('isReal')                 ;
            const toGCPData             =  this.getThisTvMainData('toGCPData')              ;
            const ingOrderData          =  this.getThisTvMainData('ingOrderData')           ;
            const ingOrderTitleA        =  this.getThisTvMainData('ingOrderTitleA')         ;
            const uncloseOrdersA2d      =  this.getThisTvMainData('uncloseOrdersA2d')       ;
            const uncloseOrdersTitleA   =  this.getThisTvMainData('uncloseOrdersTitleA')    ;
            const tradeHistoryTitleA    =  this.getThisTvMainData('tradeHistoryTitleA')     ;
            const minEnExPosition       =  this.getThisTvMainData('minEnExPosition')        ;
            const allGotProfit          =  this.getThisTvMainData('allGotProfit')           ;
            const allTradeFee           =  this.getThisTvMainData('allTradeFee')            ;
            const inCoin                =  this.getThisTvMainData('inCoin')                 ;
            const inFund                =  this.getThisTvMainData('inFund')                 ;
            const ifOrderWaiting        =  this.getThisTvMainData('ifOrderWaiting')         ;
            const allPosition           =  this.getThisTvMainData('allPosition')            ;
            const avgBuyPrice           =  this.getThisTvMainData('avgBuyPrice')            ;
            const netProfit             =  this.getThisTvMainData('netProfit')              ;
            const hghBuyPriceUnclose    =  this.getThisTvMainData('hghBuyPriceUnclose')     ;
            const lowBuyPriceUnclose    =  this.getThisTvMainData('lowBuyPriceUnclose')     ;
            const gridNum               =  this.getThisTvMainData('gridNum')                ;

            if (!isStrictTrue(ifOrderWaiting)) { return true }

            ingOrderData.isReal             = isReal                                                    ;
            ingOrderData.TradingSymbol      = TradingSymbol                                             ;
            ingOrderData.spreadsheetID      = spreadsheetID                                             ;
            ingOrderData.lst_allGotProfit   = ToStrictNumber(allGotProfit   , 0                      )  ;
            ingOrderData.lst_allTradeFee    = ToStrictNumber(allTradeFee    , 0                      )  ;
            ingOrderData.inCoin             = ToStrictNumber(inCoin         , 0                      )  ;
            ingOrderData.inFund             = ToStrictNumber(inFund         , 0                      )  ;
            ingOrderData.BaseCoinPrice      = ToStrictNumber(BaseCoinPrice  , mainData.BaseCoinPrice )  ;

            ingOrderData.ifWaitingThenCancel = true;
            if (ingOrderData.ing_buysell === CV.order_BUY  && TradingSymbolPrice < ToStrictNumber(ingOrderData.ing_orderPrice, 0) * (1 + waveUpChg)) { ingOrderData.ifWaitingThenCancel = false }
            if (ingOrderData.ing_buysell === CV.order_SELL && TradingSymbolPrice > ToStrictNumber(ingOrderData.ing_orderPrice, 0) * (1 + waveDnChg)) { ingOrderData.ifWaitingThenCancel = false }
            if (ingOrderData.ing_reason.includes('from GS')) {ingOrderData.ifWaitingThenCancel = false}
            if (this.thereCommandFromGS && this.commandData.toCancel) { // 查看是否有来自最高等级的GS交易命令
                AddSetMessage(this.alertMessageSet, 'Get toCancel signal from GS');
                ingOrderData.ifWaitingThenCancel = true;
            } 

            // 去交易所查看成交情况
            thisLogs.AddNewLogLine('ToCheckWaitingOrder()') ;
            ingOrderData.thisLogs = thisLogs ;
            await CheckOrderConfirm(ingOrderData);
            if (!ingOrderData.respOK) {throw new Error('交易所返回数据有错')}

            const w_toUpdateRangeList       = []            ;
            const w_toClearRangeSet         = new Set()     ;
            const w_toAppendTradeHistory    = {}            ;
            const w_toAppendUncloseOrders   = {}            ;

            // 对于部分成交的情况,
            // 按照成交逻辑, 如果返回order_cancel的话, 表示订单没有任何成交
            // 如果传入了撤单命令, 但是订单有成交的话, 返回的订单状态为order_confirm, 但是ing_qty参数做了修改
            // 如果ifWaitingThenCancel = false,  只修改ing_orderStatus一个变量
            // 如果ifWaitingThenCancel = true ,  当做confirm来判断
            // 需要注意的是卖单, 如果部分成交的话, 不能简单地将uncloseOrders中的那个订单删掉, 需要修改那一行, 而不是删掉那一行

            if (ingOrderData.ing_orderStatus === CV.order_confirm ) {
                this.toReNewBeforeWrite = true;
                this.lstTradeTime = ingOrderData.ing_confirmTimestamp;
                this.ifOrderWaiting = false;

                if (ingOrderData.ing_buysell === CV.order_BUY) {
                    const newUncloseOrderLine = uncloseOrdersTitleA.map(v => isStrictNumber(ingOrderData['ing_' + v]) ? ingOrderData['ing_' + v] : (ingOrderData['ing_' + v] || CV.NA));
                    uncloseOrdersA2d.push(newUncloseOrderLine);

                    this.gridNum = ToStrictNumber(gridNum, 0) + 1;
                    this.therePosition = true;
                    this.allPosition = ToStrictNumber(allPosition, 0) + ingOrderData.ing_qty;
                    this.avgBuyPrice = ingOrderData.ing_avgBuyPrice;
                    this.hghBuyPriceUnclose =  ingOrderData.confirmPrice > ToStrictNumber(hghBuyPriceUnclose, 0) ? ingOrderData.confirmPrice : hghBuyPriceUnclose ;
                    this.lowBuyPriceUnclose =  ingOrderData.confirmPrice < ToStrictNumber(lowBuyPriceUnclose, 0) || !isStrictNumber(lowBuyPriceUnclose)? ingOrderData.confirmPrice : lowBuyPriceUnclose ;
                    // this.netProfit 无变化
                }
                if (ingOrderData.ing_buysell === CV.order_SELL) {
                    const index_orderID         =  uncloseOrdersTitleA.indexOf('orderID')       ;
                    const index_serial          =  uncloseOrdersTitleA.indexOf('serial')        ;
                    const index_confirmPrice    =  uncloseOrdersTitleA.indexOf('confirmPrice')  ;
                    const index_qty             =  uncloseOrdersTitleA.indexOf('qty')           ;
                    const index_pXq             =  uncloseOrdersTitleA.indexOf('pXq')           ;

                    const thisSellSerial = -1 * ingOrderData.ing_serial;
                    const indexOfBoughtOrder = uncloseOrdersA2d.findIndex(orderA => Math.abs(orderA[index_serial] - thisSellSerial) < 0.1);
                    if (indexOfBoughtOrder < 0) {throw new Error('无法在未成交买单中找到对应的现在的卖单')}
                    if (isStrictNumber(ingOrderData.ing_isPartial) && ingOrderData.ing_isPartial < 1) {
                        // 卖单部分成交的情况, 相对比较复杂
                        const theBoughtOrder = uncloseOrdersA2d[indexOfBoughtOrder] ; // 直接拿到的就是对应的订单的地址, 对他的修改相当于直接修改原始订单
                        theBoughtOrder[index_orderID]   =  'PB-' + GetTimeStringWithOffset(8, timestamp)                    ;
                        theBoughtOrder[index_qty]       =  (1-ingOrderData.ing_isPartial) * theBoughtOrder[index_qty]       ;
                        theBoughtOrder[index_pXq]       =  theBoughtOrder[index_confirmPrice] * theBoughtOrder[index_qty]   ;
                        // uncloseOrdersA2d[indexOfBoughtOrder] = theBoughtOrder ; // 这一行可以去掉, 因为引用的直接是地址
                        this.gridNum = ToStrictNumber(gridNum, 0) ;
                    } else {
                        uncloseOrdersA2d.splice(indexOfBoughtOrder, 1) ;
                        this.gridNum = ToStrictNumber(gridNum, 0) - 1  ;
                    }

                    this.allPosition = allPosition + ingOrderData.ing_qty ;
                    if (this.allPosition < minEnExPosition) {this.allPosition = 0}
                    this.therePosition = this.allPosition > minEnExPosition ;
                    // this.gridNum be updated in previous if-else
                    this.netProfit = ToStrictNumber(netProfit, 0) + ingOrderData.ing_qty * (ingOrderData.ing_confirmPrice - avgBuyPrice) + ingOrderData.ing_tradeFee;
                    if (uncloseOrdersA2d.length > 0) {
                        let lowBuyPriceUnclose = uncloseOrdersA2d[0][index_confirmPrice];
                        let hghBuyPriceUnclose = lowBuyPriceUnclose;
                        for (const uncloseOrder of uncloseOrdersA2d) {
                            if (uncloseOrder[index_confirmPrice] < lowBuyPriceUnclose) { lowBuyPriceUnclose = uncloseOrder[index_confirmPrice] }
                            if (uncloseOrder[index_confirmPrice] > hghBuyPriceUnclose) { hghBuyPriceUnclose = uncloseOrder[index_confirmPrice] }
                        }
                        this.lowBuyPriceUnclose = lowBuyPriceUnclose;
                        this.hghBuyPriceUnclose = hghBuyPriceUnclose;
                    } else {
                        this.lowBuyPriceUnclose = CV.NA;
                        this.hghBuyPriceUnclose = CV.NA;
                    }
                }

                w_toClearRangeSet.add(toGCPData.ingOrderLine);
                w_toClearRangeSet.add(toGCPData.uncloseOrdersRange);

                const newTradeHistoryA = tradeHistoryTitleA.map(v => isStrictNumber(ingOrderData['ing_' + v]) ? ingOrderData['ing_' + v] : (ingOrderData['ing_' + v] || CV.NA));
                w_toAppendTradeHistory.toAppend     = true                          ;
                w_toAppendTradeHistory.range        = toGCPData.tradeHistoryRange   ;
                w_toAppendTradeHistory.values       = [newTradeHistoryA]            ;

                // if (uncloseOrdersA2d.length > 0) { w_toUpdateRangeList.push({ range: toGCPData.uncloseOrdersRange, values: uncloseOrdersA2d }) }
                if (uncloseOrdersA2d.length > 0) {
                    w_toAppendUncloseOrders.toAppend     = true                         ;
                    w_toAppendUncloseOrders.range        = toGCPData.uncloseOrdersRange ;
                    w_toAppendUncloseOrders.values       = uncloseOrdersA2d             ;
                }

                const thisMessage = isStrictNumber(ingOrderData.ing_isPartial) ?
                    (ingOrderData.ing_buysell === CV.order_BUY ? "buy" : "sell") + `Order partially ${Math.round(1000*ingOrderData.ing_isPartial)/10}% confirmed, but order canceled` :
                    (ingOrderData.ing_buysell === CV.order_BUY ? "buy" : "sell") + `Order fully confirmed`;

                AddSetMessage(this.alertMessageSet, thisMessage) ;
                this.toSendEmail = true ;

                const newWebLine = `${botNumber} ${ingOrderData.ing_confirmDate} -> order confirmed, id: ${ingOrderData.ing_orderID}`;
                ToWeb_AddNewLine({ type: 'trade', message: newWebLine });
            }

            if (ingOrderData.ing_orderStatus === CV.order_partial && ingOrderData.ing_partial - ingOrderData.lst_partial> 0.1 ) {
                const new_ingOrderLineA = ingOrderTitleA.map(v => isStrictNumber(ingOrderData[v]) ? ingOrderData[v] : ingOrderData[v] || CV.NA);
                w_toUpdateRangeList.push({ range: toGCPData.ingOrderLine, values: [new_ingOrderLineA] });
                AddSetMessage(this.alertMessageSet, (ingOrderData.ing_buysell === CV.order_BUY ? "buy" : "sell") + "Order more partial confirmed");
                this.toSendEmail = true ;
            }

            if (ingOrderData.ing_orderStatus === CV.order_cancel) {
                w_toClearRangeSet.add(toGCPData.ingOrderLine);
                AddSetMessage(this.alertMessageSet, (ingOrderData.ing_buysell === CV.order_BUY ? "buy" : "sell") + "Order canceled");
                this.toSendEmail = true ;

                const newWebLine = `${botNumber} ${GetTimeStringWithOffset(8, timestamp)} -> order canceled, id: ${ingOrderData.ing_orderID}`;
                ToWeb_AddNewLine({ type: 'trade', message: newWebLine });
            }


            if (w_toClearRangeSet.size > 0) {
                const toClearRangeList = Array.from(w_toClearRangeSet).map(v => makeRequestBodyArrayofBatchUpdate_clear({
                    sheetID: this.sheetsID[v.split('!')[0]],
                    range: v
                }));
                this.batchUpdateList.push(...toClearRangeList);
            }

            if (w_toUpdateRangeList.length > 0) {
                const toClearUpdateRangeList = w_toUpdateRangeList.map(v => makeRequestBodyArrayofBatchUpdate_clearUpdate({
                    sheetID: this.sheetsID[v.range.split('!')[0]],
                    range: v.range,
                    values: v.values
                })).flat();
                this.batchUpdateList.push(...toClearUpdateRangeList);
            }
            
            if (isStrictTrue(w_toAppendTradeHistory.toAppend)) {
                const w_toAppendTradeLine = makeRequestBodyArrayofBatchUpdate_append({
                    sheetID: this.sheetsID[w_toAppendTradeHistory.range.split('!')[0]],
                    values: w_toAppendTradeHistory.values
                });
                this.batchUpdateList.push(w_toAppendTradeLine);
            }

            if (isStrictTrue(w_toAppendUncloseOrders.toAppend)) {
                const w_toAppendUncloseOrdersLines = makeRequestBodyArrayofBatchUpdate_append({
                    sheetID: this.sheetsID[w_toAppendUncloseOrders.range.split('!')[0]],
                    values: w_toAppendUncloseOrders.values
                });
                this.batchUpdateList.push(w_toAppendUncloseOrdersLines);
            }
            
            return true;
        } catch (e) { return this.returnRunningWellErrMessage('ToCheckWaitingOrder()失败', e.message) }

    } ,

    /**
     * 将this大对象中的数据写入GS
     * @returns 因为有try/catch, 不会抛出错误
     * @returns true表示写入成功
     * @returns string: 具体的出错信息
     */
    async WriteToGS_ReleaseLocks() {
        try {
            const thisLogs              = this.getThisTvMainData('thisLogs')            ;
            const tvData                = this.getThisTvMainData('tvData')              ;
            const timestamp             = this.getThisTvMainData('timestamp')           ;
            const mainData              = this.getThisTvMainData('mainData')            ;
            const toGCPData             = this.getThisTvMainData('toGCPData')           ;
            const toReNewBeforeWrite    = this.getThisTvMainData('toReNewBeforeWrite')  ;
            const toWriteHghLow         = this.getThisTvMainData('toWriteHghLow')       ;
            
            if (isStrictTrue(toReNewBeforeWrite)) { this.CalcuBuySellLimit() }

            const r_updateDataToBot = this.updateDataToBot(tvData) ;
            if (!isStrictTrue(r_updateDataToBot)) {throw new Error('updateDataToBot() 失败: \n' + ToStrictString(r_updateDataToBot, CV.NA))}

            if (this.alertMessageSet.size > 0) { this.alertMessage = StrFromSetMessage(this.alertMessageSet) }

            this.gcpWriteTime = Date.now();

            if (isStrictTrue(toWriteHghLow)) {
                const newHghLowV = [    [this.initiated             ]   ,
                                        [this.initiateTime          ]   ,
                                        [this.inTradingSymbolPrice  ]   ,
                                        [this.inBaseCoinPrice       ]   ,
                                        [this.initialFund           ]   ,
                                        [this.hghestFund            ]   ,
                                        [this.lowestFund            ]   ,
                                        [this.initialCoin           ]   ,
                                        [this.hghestCoin            ]   ,
                                        [this.lowestCoin            ]   ]   ;

                this.batchUpdateList.push(...makeRequestBodyArrayofBatchUpdate_clearUpdate({
                    sheetID: this.sheetsID[toGCPData.HghLowRange.split('!')[0]],
                    range: toGCPData.HghLowRange,
                    values: newHghLowV
                }));
            }

            this.batchUpdateList.push(makeRequestBodyArrayofBatchUpdate_clear({
                sheetID: this.sheetsID[toGCPData.toWriteMainRange.split('!')[0]],
                range: toGCPData.toWriteMainRange
            }));

            this.batchUpdateList.push(makeRequestBodyArrayofBatchUpdate_append({
                sheetID: this.sheetsID[toGCPData.toWriteMainRange.split('!')[0]],
                values: ObjToA2dNumBoolStr(this)
            }));

            this.batchUpdateList.push(makeRequestBodyArrayofBatchUpdate_update({
                sheetID: this.sheetsID[toGCPData.lockRange.split('!')[0]],
                range: toGCPData.lockRange,
                values: [[CV.noLOCK]]
            }));


            const r_gslock = await this.gslock_waitOK() ;
            if (!isStrictTrue(r_gslock)) { throw new Error(ToStrictString(r_gslock)) }

            thisLogs.AddNewLogLine('去往GS更新最终数据') ;
            await try3times(BatchUpdateGS, this.spreadsheetID, this.batchUpdateList) ;
            thisLogs.AddNewLogLine('往GS更新最终数据成功') ;

            thisLogs.AddNewLogLine('去执行get_gsData(), 将获得数据存入缓存');
            const r_get_gsData = await this.get_gsData();
            const timestamp_new = this.mainData.timestamp ; // get_gsData() 会修改mainData
            if      (!isStrictTrue(r_get_gsData) || isStrictString(r_get_gsData)) { throw new Error('get_gsData() 失败: \n' + r_get_gsData) }
            else if (timestamp_new !== timestamp) {throw new Error('get_gsData() 失败: timestamp 不匹配\n') }
            else { thisLogs.AddNewLogLine('get_gsData()并写入缓存成功') }

            const r_releaseTradeBotLOCK = this.releaseTradeBotLOCK();
            if (!r_releaseTradeBotLOCK || isStrictString(r_releaseTradeBotLOCK)) {
                const errMessage = 'ReleaseTradeBotLOCK() 失败: ' + r_releaseTradeBotLOCK ;
                // 无法为GS解锁, 是严重错误, 需要手动解锁
                this.addRunningWellMessage(errMessage);
                throw new Error(errMessage);
            } else {thisLogs.AddNewLogLine('TradeBotLock释放成功') }

            return true;
        } catch (e) { return this.returnRunningWellErrMessage('WriteToGS_ReleaseLocks()失败', e.message) }

    } ,

    async ToSendAlertMessage() {
        try {
            const toGCPData = this.getThisTvMainData('toGCPData') ;

            const getDataList = [] ; 
            getDataList.push({name: 'toReadA2d'             , range: toGCPData.toReadRange              }) ;
            getDataList.push({name: 'toEmailA2d'            , range: toGCPData.toEmailRange             }) ;

            const rangesList    = getDataList.map(v => v.range) ;
            const valuesArray   = await try3times(BatchGetGS, this.spreadsheetID, rangesList, 'read');

            let toReadA2d, toEmailA2d ;
            for (const [i, v] of getDataList.entries()) {
                if (v.name === 'toReadA2d' ) {toReadA2d  = valuesArray[i] ; continue ;} 
                if (v.name === 'toEmailA2d') {toEmailA2d = valuesArray[i] ; continue ;} 
            }

            this.sendToTG(toReadA2d).catch(() => { });
            this.sendToEmail(toEmailA2d).catch(() => { });

        } catch (e) { return e.message.trim() }
    } ,

    /**
     * 发送TG
     * @returns 会抛出错误, 但无返回值
     */
    async sendToTG(toReadA2d) {
        const messageString = FormatMatrixToString(toReadA2d);
        const subject = (isStrictTrue(this.getThisTvMainData('isReal')) ? "Real_" : "") +
            this.botNumber + '_' + GetTimeStringWithOffset(8, this.timestamp) + '_' + this.TradingSymbol + '_' + GetTimeStringWithOffset(8, this.realTradeTime);
        await SendTG(subject, messageString);
    } ,

    /**
     * 发送Email
     * @returns 会抛出错误, 但无返回值
     */
    async sendToEmail(toEmailA2d) {
        if (this.toSendEmail) {
            const messageHTML = ConvertRowsToHtmlTable(toEmailA2d);
            const mail_subject = (isStrictTrue(this.getThisTvMainData('isReal')) ? "Real_" : "") +
                this.botNumber + '_' + GetTimeStringWithOffset(8, this.timestamp) + '_' + this.TradingSymbol + '_' + GetTimeStringWithOffset(8, this.realTradeTime);
            await SendEmail(mail_subject, messageHTML);
        }
    } ,

} ;

/**
 * 
 * @param {Object} tvData 
 * @param {LogsWithTime} thisLogs 
 * @returns 
 */
export async function HandleTradeBot(tvData, thisLogs) {
    // 清洗来自TV的数据
    Object.keys(tvData).forEach(key => {
        tvData[key] = ToStrictNumBoolStr(tvData[key], 'notAvailableValueFromTV') ;
        if ( isStrictString(tvData[key]) && tvData[key].includes(CV.HuanHang) ) { tvData[key] = tvData[key].replaceAll(CV.HuanHang, '\n').trim() }
    } ) ;


    // 用于计时，计算每个任务的执行时间
    const   thisTime            = new DATETIME()    ;
    let     theLongestTime      =  0                ;
    let     theLongestTimeTask  =  ''               ;

    const bot = Object.create(TradeBot);
    thisLogs.AddNewLogLine(`创建机器人成功`)
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'CreateTradeBot' ; thisTime.UpdateTime() ;}

    thisLogs.AddNewLogLine('去执行CreateBasicAttr()') ;
    const r_CreateBasicAttr = await bot.CreateBasicAttr(tvData, thisLogs);
    if (isObjectOfKeyValue(r_CreateBasicAttr) && Object.hasOwn(r_CreateBasicAttr, 'NotError')) { return r_CreateBasicAttr }
    if (!r_CreateBasicAttr || isStrictString(r_CreateBasicAttr)) { throw new Error('CreateBasicAttr() 失败: \n' + r_CreateBasicAttr) }
    if (isStrictTrue(r_CreateBasicAttr)) { thisLogs.AddNewLogLine('CreateBasicAttr() success') }
    if (thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'CreateBasicAttr()' ; thisTime.UpdateTime() ;}


    thisLogs.AddNewLogLine('去执行ToCheckInitiate()') ;
    const r_ToCheckInitiate = await bot.ToCheckInitiate();
    if (!r_ToCheckInitiate || isStrictString(r_ToCheckInitiate)) { throw new Error('ToCheckInitiate() 失败: \n' + r_ToCheckInitiate) }
    if (isStrictTrue(r_ToCheckInitiate)) { thisLogs.AddNewLogLine('ToCheckInitiate() success') }
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'ToCheckInitiate()' ; thisTime.UpdateTime() ;}


    thisLogs.AddNewLogLine('去执行CheckAllPosition_withBroker()') ;
    const r_CheckAllPosition_withBroker = await bot.CheckAllPosition_withBroker();
    if (!r_CheckAllPosition_withBroker || isStrictString(r_CheckAllPosition_withBroker)) { throw new Error('CheckAllPosition_withBroker() 失败: \n' + r_CheckAllPosition_withBroker) }
    if (isStrictTrue(r_CheckAllPosition_withBroker)) { thisLogs.AddNewLogLine('CheckAllPosition_withBroker() success') }
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'CheckAllPosition_withBroker()' ; thisTime.UpdateTime() ;}


    bot.CalcuBuySellLimit();
    thisLogs.AddNewLogLine('CalcuBuySellLimit() success');
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'CalcuBuySellLimit()' ; thisTime.UpdateTime() ;}

    thisLogs.AddNewLogLine('去执行ToCheckFundFee()') ;
    const r_ToCheckFundFee = await bot.ToCheckFundFee();
    if (!r_ToCheckFundFee || isStrictString(r_ToCheckFundFee)) { throw new Error('ToCheckFundFee() 失败: \n' + r_ToCheckFundFee) }
    if (isStrictTrue(r_ToCheckFundFee)) { thisLogs.AddNewLogLine('ToCheckFundFee() success') }
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'ToCheckFundFee()' ; thisTime.UpdateTime() ;}


    thisLogs.AddNewLogLine('去执行ToSell()') ;
    const r_ToSell = await bot.ToSell();
    if (!r_ToSell || isStrictString(r_ToSell)) { throw new Error('ToSell() 失败: \n' + r_ToSell) }
    if (isStrictTrue(r_ToSell)) { thisLogs.AddNewLogLine('ToSell() success') }
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'ToSell()' ; thisTime.UpdateTime() ;}


    thisLogs.AddNewLogLine('去执行ToBuy()') ;
    const r_ToBuy = await bot.ToBuy();
    if (!r_ToBuy || isStrictString(r_ToBuy)) { throw new Error('ToBuy() 失败: \n' + r_ToBuy) }
    if (isStrictTrue(r_ToBuy)) { thisLogs.AddNewLogLine('ToBuy() success') }
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'ToBuy()' ; thisTime.UpdateTime() ;}


    thisLogs.AddNewLogLine('去执行ToCheckWaitingOrder()') ;
    const r_ToCheckWaitingOrder = await bot.ToCheckWaitingOrder();
    if (!r_ToCheckWaitingOrder || isStrictString(r_ToCheckWaitingOrder)) { throw new Error('ToCheckWaitingOrder() 失败: \n' + r_ToCheckWaitingOrder) }
    if (isStrictTrue(r_ToCheckWaitingOrder)) { thisLogs.AddNewLogLine('ToCheckWaitingOrder() success') }
    if(thisTime.HowLongToNOW() > theLongestTime) { theLongestTime = thisTime.HowLongToNOW() ; theLongestTimeTask = 'ToCheckWaitingOrder()' ; thisTime.UpdateTime() ;}


    // WriteToGS_ReleaseLocks() 不需要计时
    thisLogs.AddNewLogLine('去执行WriteToGS_ReleaseLocks()') ;
    const r_WriteToGS_ReleaseLocks = await bot.WriteToGS_ReleaseLocks();
    if (!r_WriteToGS_ReleaseLocks || isStrictString(r_WriteToGS_ReleaseLocks)) { throw new Error('WriteToGS_ReleaseLocks() 失败: \n' + r_WriteToGS_ReleaseLocks) }
    if (isStrictTrue(r_WriteToGS_ReleaseLocks)) { thisLogs.AddNewLogLine('WriteToGS_ReleaseLocks() success') }

    // ToSendAlertMessage() 不需要计时
    thisLogs.AddNewLogLine('去执行toSendAlertMessage(), 后台运行，不等待，不报错');
    bot.ToSendAlertMessage().catch(() => { });

    thisLogs.AddNewLogLine(`theLongestTime: ${theLongestTime} ms, theLongestTimeTask: ${theLongestTimeTask}`) ;

    return true ;

}
