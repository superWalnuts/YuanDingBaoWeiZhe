"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.configs = exports.unload = exports.load = void 0;
const load = function () {
    console.log('imager: builder load');
};
exports.load = load;
const unload = function () {
    console.log('imager: builder unload');
};
exports.unload = unload;
exports.configs = {
    '*': {
        hooks: './hooks'
    }
};
