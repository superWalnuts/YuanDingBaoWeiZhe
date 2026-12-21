import { instantiate } from "cc"
import { CustomAdManager } from "../ad/CustomAdManager"
import { OpenAPIManager } from "../platform/OpenAPIManager"
import { RewardedVideoAdManager } from "../ad/RewardedVideoAdManager"
import { RewardedVideoWaterfall } from "../ad/RewardedVideoWaterfall"
import ResMgr, { AssetType } from "../manager/ResMgr"
import { ClientMonitorType, EventType, NetWorkManager } from "../network/NetWorkManager"
import { LaunchData, SystemInfo } from "../platform/Base/BaseOpenAPI"
import { AdUtils } from "../utils/AdUtils"
import { EnvUtils } from "../utils/EnvUtils"
import { ViewUtils } from "../utils/ViewUtils"
import { ClickShowAdNode } from "../view/ClickShowAdNode"
import PrivacyAlert from "../view/PrivacyAlert"
import { AdGlobal, ShowMoreAdType } from "./AdGlobal"
import { AdDataQueryDisposeBase } from "./AdDataQueryDisposeBase"
import { BannerAdManager } from "../ad/BannerAdManager"
import { InterstitialAdManager } from "../ad/InterstitialAdManager"

export class AdDataQueryDisposeMini extends AdDataQueryDisposeBase {

    private static _inst: AdDataQueryDisposeMini;
    public static get inst(): AdDataQueryDisposeMini {
        if (this._inst == null) {
            this._inst = new AdDataQueryDisposeMini();
        }
        return this._inst;
    }

    public privacyAlert: PrivacyAlert = null;
    public clickShowAdNode: ClickShowAdNode = null;

    public async initHomeView() {
        // 切场景后节点会被释放，引用可能仍非空但已失效，需重建
        if (this.privacyAlert?.isValid && this.clickShowAdNode?.isValid) {
            return;
        }
        this.privacyAlert = null;
        this.clickShowAdNode = null;
        let node = ViewUtils.createFullScreenTopNode('HomeAdFullScreenRoot')
        if (!node) {
            return;
        }
        await ResMgr.ins.loadBundle('adbundle', 'adbundle')
        await ResMgr.ins.loadRes('adbundle', AssetType.Prefab)
        let clickShowAdNodePrefab = await ResMgr.ins.getPrefab('adbundle', 'ClickShowAdNode')
        let privacyAlertPrefab = await ResMgr.ins.getPrefab('adbundle', 'PrivacyAlert')
        this.clickShowAdNode = instantiate(clickShowAdNodePrefab).getComponent(ClickShowAdNode);
        this.privacyAlert = instantiate(privacyAlertPrefab).getComponent(PrivacyAlert);
        node.addChild(this.clickShowAdNode.node)
        node.addChild(this.privacyAlert.node)
        this.clickShowAdNode.node.active = false
        this.privacyAlert.node.active = false
    }

    static updateGlobalData = async (launchData: LaunchData, systemInfo: SystemInfo) => {
        // 设置渠道信息
        AdGlobal.companyKey = systemInfo.companyKey
        AdGlobal.appKey = systemInfo.appKey
        AdGlobal.channel = launchData?.query?.channel
        AdGlobal.group = launchData?.query?.group
        AdGlobal.version = systemInfo.version
        AdGlobal.brand = systemInfo.brand
        AdGlobal.platformVersionCode = systemInfo.platformVersionCode

        // 其他参数
        AdGlobal.options = launchData?.query
        AdGlobal.clickId = launchData?.query?.clickId
        AdGlobal.forbidPrivacyDialog = systemInfo.forbidPrivacyDialog
        OpenAPIManager.inst.adUsableStr = launchData?.query?.adUsableStr

        // 唯一标识
        AdGlobal.oaid = systemInfo.oaid
        AdGlobal.imei = systemInfo.imei
        AdGlobal.androidId = systemInfo.androidId
        AdGlobal.deviceId = await AdGlobal.getDeviceId()
        AdGlobal.multipleAd = systemInfo.multipleAd
        
        if (!launchData?.query?.multipleAd || launchData?.query?.multipleAd === 'false') {
            AdGlobal.multipleAd = false
        }

        if (!AdGlobal.channel || AdGlobal.channel.length === 0) {
            AdGlobal.channel = 'NATURAL'
        }

        if (EnvUtils.VIVO()) {
            let updateChannel = AdUtils.getUpdateChannel()
            if (updateChannel) {
                AdGlobal.channel = updateChannel
                NetWorkManager.inst.uploadEventData('app_auto_reload', EventType.Frequency)
            }
        }
    }

    // 处理渠道请求
    public async disposeChannelData() {

        OpenAPIManager.inst.addOnHideListener('home_on_hideListener', this.startOnHideListener)
        OpenAPIManager.inst.addOnShowListener('home_on_showListener', this.startOnShowListener)

        let launchData = await OpenAPIManager.inst.getLaunchOptionsAsync()
        let systemInfo = await OpenAPIManager.inst.getSystemInfo()

        await AdDataQueryDisposeMini.updateGlobalData(launchData, systemInfo)

        // 查询游戏配置
        let gameConfig = await NetWorkManager.inst.getGameConfig()

        // 优先使用服务端渠道
        if (gameConfig && gameConfig.channel && gameConfig.channel !== AdGlobal.channel) {
            AdGlobal.channel = gameConfig.channel
        }

        // 设置服务端AB实验分组
        if (gameConfig && gameConfig.group) {
            AdGlobal.group = gameConfig.group
        } else {
            AdGlobal.group = 'normal'
        }

        // 设置游戏启动参数
        if (launchData?.query?.group) {
            AdGlobal.group = launchData?.query?.group
        }

        if (gameConfig && gameConfig.adType) {
            AdGlobal.adType = gameConfig.adType
        }

        if (window["showStartIsLose"]) {
            AdGlobal.adType = ShowMoreAdType.NONE
        }

        // AdGlobal.adType = ShowMoreAdType.HIGH
        // gameConfig.restartMaxCount = 1000
        // gameConfig.useUpdateRestart = true

        if (!window["startJsRun"]) {
            NetWorkManager.inst.uploadEventData('app_start', EventType.Frequency)
        }

        // 设置上传条件
        if (gameConfig && gameConfig.uploadAdIncome) {
            AdGlobal.uploadAdIncome = gameConfig.uploadAdIncome
        }

        if (gameConfig && gameConfig.adSpaceTypeEcpmInfoV2) {
            AdGlobal.adSpaceTypeEcpmInfo = gameConfig.adSpaceTypeEcpmInfoV2
        }


        if (gameConfig && gameConfig.useUpdateRestart === true) {
            AdGlobal.useUpdateRestart = true
        }

        if (gameConfig && gameConfig.restartMaxCount !== undefined && gameConfig.restartMaxCount !== null) {
            AdGlobal.restartMaxCount = gameConfig.restartMaxCount
        }

        if (gameConfig && gameConfig.restartTimeout !== undefined && gameConfig.restartTimeout !== null) {
            AdGlobal.restartTimeout = gameConfig.restartTimeout
        }

        if (gameConfig && gameConfig.startShowAdCount !== undefined && gameConfig.startShowAdCount !== null) {
            AdGlobal.startShowAdCount = gameConfig.startShowAdCount
        }

        if (gameConfig && gameConfig.adShowLoopTimeout !== undefined && gameConfig.adShowLoopTimeout !== null) {
            AdGlobal.adShowLoopTimeout = gameConfig.adShowLoopTimeout
        }

        if (gameConfig && gameConfig.startShowCustomAdCount !== undefined && gameConfig.startShowCustomAdCount !== null) {
            AdGlobal.startShowCustomAdCount = gameConfig.startShowCustomAdCount
        }

        if (gameConfig && gameConfig.startCustomAdLoopTimeout !== undefined && gameConfig.startCustomAdLoopTimeout !== null) {
            AdGlobal.startCustomAdLoopTimeout = gameConfig.startCustomAdLoopTimeout
        }

        AdGlobal.adUnitIdEcpmInfo = gameConfig?.adUnitIdEcpmInfo;

        if (AdGlobal.multipleAd) {
            RewardedVideoWaterfall.inst.addNewAdToList(3)
        } else {
            RewardedVideoAdManager.inst.preloadAd()
        }

        // 上传启动归因
        if (AdGlobal.channel != 'NATURAL') {
            NetWorkManager.inst.uploadAttributionData(ClientMonitorType.START)
        }

        // 启动不展示广告的用户数
        if (AdGlobal.adType === ShowMoreAdType.NONE) {
            NetWorkManager.inst.uploadEventData('app_start_no_ad', EventType.Frequency)
        }

        if (AdGlobal.adType === ShowMoreAdType.LOW) {
            NetWorkManager.inst.uploadEventData('app_start_low_ad', EventType.Frequency)
        }

        if (AdGlobal.adType === ShowMoreAdType.MIDDLE) {
            NetWorkManager.inst.uploadEventData('app_start_middle_ad', EventType.Frequency)
        }

        if (AdGlobal.adType === ShowMoreAdType.HIGH) {
            NetWorkManager.inst.uploadEventData('app_start_high_ad', EventType.Frequency)
        }

        if (EnvUtils.OPPO()) {
            if (AdGlobal.adType === ShowMoreAdType.HIGH && !window["showStartVideoWillShow"]) {
                this.showMoreRewardedAdHigh()
            }
        }

        if (EnvUtils.VIVO()) {
            if (AdGlobal.adType === ShowMoreAdType.HIGH && !window["showStartVideoWillShow"]) {
                this.showMoreRewardedAdHigh()
                this.showMoreCustomAdHigh()
            }

            if (AdGlobal.adType === ShowMoreAdType.MIDDLE && !window["showStartVideoWillShow"]) {
                this.showMoreCustomAdHigh(2)
            }
        }

        if (EnvUtils.RONGYAO()) {
            if (AdGlobal.adType === ShowMoreAdType.HIGH && !window["showStartVideoWillShow"]) {
                this.showMoreRewardedAdHigh()
            }
        }
        // 开始查询归因
        AdGlobal.inst.startQueryKeyAction()
    }

    private showMoreRewardedAdHigh = async (startShowAdCount?: number, startErrorCount?: number, timeOut?: number) => {
        if (AdGlobal.startAdIsShow) {
            return
        }
        AdGlobal.startAdIsShow = true

        let maxShowCount = startShowAdCount || AdGlobal.startShowAdCount
        let maxErrorCount = startErrorCount || 500
        let errorCount = 0
        let showCount = 0

        RewardedVideoAdManager.inst.needEndPreload = false
        for (let index = 0; index < 10000; index++) {
            if (window["showStartVideoWillShow"] && !window["showStartVideoShowed"]) {
                await AdUtils.timeOut(1000)
                continue
            }
            let result = null
            if (AdGlobal.multipleAd) {
                result = await RewardedVideoWaterfall.inst.asyncShow()
            } else {
                result = await RewardedVideoAdManager.inst.asyncShow()
            }
            if (result.success) {
                showCount++
            } else {
                errorCount++
            }

            if (showCount >= maxShowCount || errorCount >= maxErrorCount) {
                break
            }

            if (timeOut) {
                await AdUtils.timeOut(timeOut)
            }

            if (EnvUtils.VIVO()) {
                await AdUtils.timeOut(200)
            } else {
                if (result.success) {
                    await AdUtils.timeOut(100)
                } else {
                    await AdUtils.timeOut(2000)
                }
            }

        }
        AdGlobal.startAdIsShow = false
    }

    private showMoreCustomAdHigh = (startShowCustomAdCount?: number) => {
        let maxShowCount = startShowCustomAdCount || AdGlobal.startShowCustomAdCount
        let customAdTimer = null
        let customAdShowCount = 0
        AdGlobal.startCustomAdIsShow = true
        CustomAdManager.inst.show(null, (success: boolean, isEnded: boolean) => { }, CustomAdManager.inst.topAdStyle())
        setTimeout(() => {
            customAdTimer = setInterval(() => {
                CustomAdManager.inst.show(null, (success: boolean, isEnded: boolean) => { }, CustomAdManager.inst.topAdStyle())
                customAdShowCount++
                if (customAdShowCount > maxShowCount) {
                    clearInterval(customAdTimer)
                    setTimeout(() => {
                        AdGlobal.startCustomAdIsShow = false
                    }, 3000);
                }
            }, AdGlobal.startCustomAdLoopTimeout);
        }, 1000);
    }

    private startOnShowListener = (res: any) => {
        AdGlobal.gameIsActive = true
        AdGlobal.onShowCount++
    }

    private startOnHideListener() {
        AdGlobal.gameIsActive = false
        if (window["showStartVideoWillShow"]) {
            return
        }
        if (EnvUtils.OPPO() && (AdGlobal.adType === ShowMoreAdType.HIGH || AdGlobal.adType === ShowMoreAdType.MIDDLE)) {
            AdUtils.nativeApplyUpdate(AdGlobal.restartTimeout, AdGlobal.restartMaxCount, () => {
                if (AdGlobal.useUpdateRestart) {
                    let updateManager = qg.getUpdateManager();
                    updateManager.applyUpdate();
                } else {
                    RewardedVideoWaterfall.inst.asyncShow()
                }
            })
        }

        if (EnvUtils.VIVO() && (AdGlobal.adType === ShowMoreAdType.HIGH)) {
            if (!CustomAdManager.inst.isClick() && !BannerAdManager.inst.isClick() && !InterstitialAdManager.inst.isClick() && !RewardedVideoAdManager.inst.isShow() && !RewardedVideoWaterfall.inst.isShow()) {
                AdUtils.nativeApplyUpdate(AdGlobal.restartTimeout, AdGlobal.restartMaxCount, () => {
                    AdUtils.setUpdateChannel()
                    let updateManager = qg.getUpdateManager();
                    updateManager.applyUpdate();
                })
            }
        }
    }


    homeViewShow = () => {
        if (AdGlobal.homeShowCount === 0) {
            NetWorkManager.inst.uploadEventData('app_launch', EventType.Frequency)
            let needPrivacyAlert = OpenAPIManager.inst.needPrivacyAlert()
            if ((AdGlobal.adType === ShowMoreAdType.NONE || AdGlobal.channel === 'NATURAL') && needPrivacyAlert) {
                let showed = OpenAPIManager.inst.showPrivacyAlert(!AdGlobal.forbidPrivacyDialog, true, (agree) => {
                    if (agree) {
                        this.homeViewShowAd()
                    }
                })
                if (!showed) {
                    this.privacyAlert?.isValid && this.privacyAlert.show((agree) => {
                        if (agree) {
                            this.homeViewShowAd()
                        }
                    })
                }
            } else {
                this.homeViewShowAd()
            }

        }
        AdGlobal.homeShowCount++
    }

    private homeViewShowAd = async () => {
        if (AdGlobal.adType === ShowMoreAdType.NONE) {
            return
        }

        let showAdCount = 0
        if (EnvUtils.OPPO() || EnvUtils.VIVO() || EnvUtils.RONGYAO()) {
            for (let index = 0; index < 100000; index++) {
                if (window["showStartVideoWillShow"] && !window["showStartVideoShowed"]) {
                    await AdUtils.timeOut(1000)
                    continue
                }

                if (AdGlobal.startAdIsShow || AdGlobal.startCustomAdIsShow) {
                    await AdUtils.timeOut(1000)
                    continue
                }

                if (EnvUtils.OPPO() && AdGlobal.adType == ShowMoreAdType.HIGH && showAdCount === 0) {
                    CustomAdManager.inst.asyncShow(null, CustomAdManager.inst.bottomAdStyle())
                    await AdUtils.timeOut(AdGlobal.adShowLoopTimeout)
                }

                if (AdGlobal.adType == ShowMoreAdType.LOW) {
                    await CustomAdManager.inst.asyncShow(null, CustomAdManager.inst.normalAdStyle())
                    await AdUtils.timeOut(AdGlobal.adShowLoopTimeout * 1.5)
                }

                if (AdGlobal.adType == ShowMoreAdType.MIDDLE || AdGlobal.adType == ShowMoreAdType.HIGH) {
                    if (showAdCount === 2 || showAdCount === 5 || showAdCount === 10) {
                        if (this.clickShowAdNode?.isValid) {
                            await this.clickShowAdNode.asyncShow("加满黄金，畅玩游戏！")
                        }
                    } else {
                        if (EnvUtils.VIVO()) {
                            this.showMoreCustomAdHigh(1)
                            await this.showMoreRewardedAdHigh(1)
                        } else {
                            await RewardedVideoWaterfall.inst.asyncShow()
                        }
                    }
                    await AdUtils.timeOut(AdGlobal.adShowLoopTimeout)
                }
                showAdCount++
            }
        }
    }

    showPrivacyAlert() {
        if (!OpenAPIManager.inst.showPrivacyAlert(true, false)) {
            this.privacyAlert.show(() => { }, true)
        }
    }

    // 处理游戏页面
    public gameViewShow = () => {
        NetWorkManager.inst.uploadEventData('app_game_show', EventType.Frequency)
        AdGlobal.gameShowCount++
    }

    public pageViewShow = () => {

    }

    public resultViewShow = () => {
        if (AdGlobal.resultShowCount === 0) {
            NetWorkManager.inst.uploadEventData('app_result_show', EventType.Frequency)
        }
        CustomAdManager.inst.show(null, (success: boolean, isEnded: boolean) => {
            this.checkGameAgain(AdGlobal.resultShowCount)
        })
        AdGlobal.resultShowCount++;
    }

    private checkGameAgain = (resultShowCount: number) => {
        if (resultShowCount === 1) {
            NetWorkManager.inst.uploadEventData('app_result_show_again', EventType.Frequency)
            OpenAPIManager.inst.installShortcut((success) => {
                if (success) {
                    NetWorkManager.inst.uploadEventData('add_shortcut', EventType.Frequency)
                }
            })
        }
    }
}


