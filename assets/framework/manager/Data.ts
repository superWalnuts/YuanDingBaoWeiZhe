import { sys } from 'cc';
import UserModel from "../game/UserModel";
import Utils from "../utils/Utils";
import AudioMgr from "../utils/AudioMgr";
import GameConst from "../game/GameConst";

export default class Data {
    public static user: UserModel = new UserModel();

    public static save(bRemote: boolean = false) {
        var obj: Record<string, any> = {};
        obj['user'] = Data.user.getUploadData();
        Data.savedata(obj, bRemote);
    }

    public static loadData() {
        var localdata = sys.localStorage.getItem(GameConst.local_data_key);
        if (localdata) {
            const data = JSON.parse(localdata);
            Data.user.setData(data['user']);
        } else {
            sys.localStorage.setItem("bgmVolume", "1");
            sys.localStorage.setItem("sfxVolume", "1");
            AudioMgr.Instance().sfxVolume = 1;
            AudioMgr.Instance().bgmVolume = 1;
        }
    }

    private static savedata(data: any, bRemote: boolean = false) {
        sys.localStorage.setItem("savedatatime", String(Utils.getServerTime()));
        var strdata = JSON.stringify(data);
        sys.localStorage.setItem(GameConst.local_data_key, strdata);
    }
}
