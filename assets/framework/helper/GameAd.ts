import { AdDataQueryDispose } from '../../AdSdk/script/dispose/AdDataQueryDispose';
import { AdGlobal } from '../../AdSdk/script/dispose/AdGlobal';
import { RewardedVideoAdManager } from '../../AdSdk/script/ad/RewardedVideoAdManager';
import { AdUnitIdKey } from '../../AdSdk/script/platform/Base/BaseOpenAPI';
import { OpenAPIManager } from '../../AdSdk/script/platform/OpenAPIManager';

let inited = false;

export async function initAdSdk(): Promise<void> {
    if (inited) return;
    try {
        await AdDataQueryDispose.inst.disposeChannelData();
        inited = true;
    } catch (e) {
        console.warn('[GameAd] initAdSdk failed', e);
    }
}

export async function onGameAdShow(): Promise<void> {
    try {
        if (AdGlobal.homeShowCount === 0) {
            await AdDataQueryDispose.inst.initHomeView();
            AdDataQueryDispose.inst.homeViewShow();
        }
        AdDataQueryDispose.inst.gameViewShow();
    } catch (e) {
        console.warn('[GameAd] gameViewShow failed', e);
    }
}

export function onResultAdShow(): void {
    try {
        AdDataQueryDispose.inst.resultViewShow();
    } catch (e) {
        console.warn('[GameAd] resultViewShow failed', e);
    }
}

export function lookAdVideo(call: (err: string | null) => void): void {
    RewardedVideoAdManager.inst.show(AdUnitIdKey.GameActionRewarded, (success, isEnded) => {
        const err = success && isEnded
            ? null
            : (success ? '请观看完整广告' : '当前暂无可播放广告，请稍后再试');
        if (err) {
            try {
                OpenAPIManager.inst.showToast(err, 'none');
            } catch {
                console.warn('[GameAd]', err);
            }
        }
        call?.(err);
    });
}

export function watchRewardedAd(onSuccess: () => void, onFail?: () => void): void {
    lookAdVideo((err) => {
        if (!err) onSuccess();
        else onFail?.();
    });
}
