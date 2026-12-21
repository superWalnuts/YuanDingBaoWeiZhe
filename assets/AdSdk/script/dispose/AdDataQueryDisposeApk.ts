import { OpenAPIManager } from "../platform/OpenAPIManager"
import { AdDataQueryDisposeBase } from "./AdDataQueryDisposeBase"

export class AdDataQueryDisposeApk extends AdDataQueryDisposeBase {

    public async initHomeView() {}
    public async disposeChannelData() {}

    // 处理首页
    public homeViewShow = () => {
        OpenAPIManager.inst.uploadPageOpenEvent("home")
    }

    public gameViewShow = async () => {
        OpenAPIManager.inst.uploadPageOpenEvent("game")
    }

    public resultViewShow = async () => {
        OpenAPIManager.inst.uploadPageOpenEvent("result")
    }

    public pageViewShow = async () => {
        OpenAPIManager.inst.uploadPageOpenEvent("other")
    }

    showPrivacyAlert() {
        OpenAPIManager.inst.showPrivacyAlert(true, false)
    }
}
