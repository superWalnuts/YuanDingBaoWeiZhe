"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.onAfterBuild = exports.onBeforeBuild = exports.unload = exports.load = exports.throwError = void 0;
exports.throwError = true;
const load = async function () {
    console.log('imager: hook load');
};
exports.load = load;
const unload = async function () {
    console.log('imager: hook unload');
};
exports.unload = unload;
const onBeforeBuild = async function (options) {
};
exports.onBeforeBuild = onBeforeBuild;
const onAfterBuild = async function (buildOption) {
    const isAuto = await Editor.Profile.getProject('imager', 'isAutoStart');
    if (isAuto == '1') {
        Editor.Message.send('imager', 'start-compress', buildOption);
    }
};
exports.onAfterBuild = onAfterBuild;
