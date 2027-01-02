"use strict";
var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));

// server/index.ts
var import_node_fs = __toESM(require("node:fs"), 1);
var import_node_http = __toESM(require("node:http"), 1);
var import_node_path = __toESM(require("node:path"), 1);
var import_node_crypto = __toESM(require("node:crypto"), 1);
var import_ws = require("ws");

// src/game/data.ts
var MAX_AURA = 8e3;
var FATIGUE_STEP = 500;
var MARK_ATK_BONUS = 500;
var HAND_LIMIT = 9;
var DECK_SIZE = 40;
var FIELD_UNIT_SLOTS = 4;
var PROGRAM_SLOTS = 4;
var MAX_MARKS = 3;
var PLAYER_LABEL = ["\u5148\u624B", "\u540E\u624B"];
var UNSETTLED_WEATHER_MEMBERS = ["\u795E\u5BAB\u5BFA\u5176\u65B9", "\u5929\u9699\u51DB\u97F3", "\u548C\u6CC9\u6E1A"];
var UNIT_META = {
  "unsettled weather": { label: "unsettled weather", members: UNSETTLED_WEATHER_MEMBERS }
};
var FOG_WIN_THRESHOLD = 22;
var FOG_ATK_PER = 300;
var CARDS = [
  // ───────────── 桃 ─────────────
  {
    id: "red_sweet_singer",
    name: "\u751C\u5FC3\u4E3B\u5531\xB7\u5FC3",
    color: "red",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1e3,
    def: 1e3,
    text: "\u767B\u573A\uFF1A\u7ED9 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08\u6BCF\u679A +500 \u821E\u53F0\u80FD\u529B\uFF0C\u6700\u591A 3 \u679A\uFF09\u3002",
    flavor: "\u8981\u628A\u5FC3\u610F\uFF0C\u5531\u5230\u6700\u540E\u4E00\u6392\uFF01",
    icon: "\u2661"
  },
  {
    id: "red_cheer_leader",
    name: "\u5E94\u63F4\u56E2\u957F\xB7\u674F",
    color: "red",
    scope: "color",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 1500,
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u6709\u5E26 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u6C14\u573A\u56DE\u590D 500 \u70B9\u3002",
    flavor: "\u5927\u5BB6\u7684\u5E94\u63F4\uFF0C\u7531\u6211\u6765\u7EDF\u6574\uFF01",
    icon: "\u273F"
  },
  {
    id: "red_cute_declaration",
    name: "\u53EF\u7231\u5BA3\u8A00",
    color: "red",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u7ED9 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF1B\u82E5\u4F60\u573A\u4E0A\u6709\u5E26 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u53EF\u7231\uFF0C\u5C31\u662F\u6700\u8BA4\u771F\u7684\u821E\u53F0\u6001\u5EA6\u3002",
    icon: "\u2661"
  },
  {
    id: "red_full_cheer",
    name: "\u6EE1\u5FC3\u5E94\u63F4",
    color: "red",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u6C14\u573A\u56DE\u590D 1000 \u70B9\uFF0C\u5E76\u7ED9 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08\u6700\u591A 3 \u679A\uFF09\u3002",
    flavor: "\u8FD9\u4EFD\u5FC3\u610F\uFF0C\u8BF7\u4E00\u5B9A\u6536\u4E0B\u3002",
    icon: "\u2665"
  },
  {
    id: "red_center_sayo",
    name: "\u95EA\u8000 Center\xB7\u5C0F\u591C",
    color: "red",
    scope: "color",
    type: "character",
    rarity: "SR",
    key: true,
    relay: 1,
    atk: 2e3,
    def: 1500,
    text: "\u767B\u573A\uFF1A\u7ED9\u5176\u4ED6\u53CB\u65B9\u89D2\u8272\u5404\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08\u4E0D\u8D85\u8FC7 3 \u679A\uFF09\u3002",
    flavor: "\u7AD9\u5230\u6700\u4E2D\u95F4\uFF0C\u5C31\u4E0D\u80FD\u8BA9\u4EFB\u4F55\u4EBA\u5931\u671B\u3002",
    icon: "\u2727"
  },
  // ───────────── 橙 ─────────────
  {
    id: "yellow_dancer_aoi",
    name: "\u6D3B\u529B\u821E\u8005\xB7\u8475",
    color: "yellow",
    scope: "color",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 500,
    keywords: ["haste"],
    text: "\u901F\u6F14\u3002\u6B64\u5361\u653B\u51FB\u65F6\uFF1A\u82E5\u4F60\u672C\u56DE\u5408\u6709\u5176\u4ED6\u89D2\u8272\u5DF2\u653B\u51FB\u8FC7\uFF0C\u6B64\u5361\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +500\u3002",
    flavor: "\u8DDF\u4E0A\u62CD\u5B50\uFF0C\u5C31\u73B0\u5728\uFF01",
    icon: "\u2605"
  },
  {
    id: "yellow_stage_manager_yuzu",
    name: "\u821E\u53F0\u76D1\u7763\xB7\u67DA",
    color: "yellow",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1e3,
    def: 1e3,
    text: "\u767B\u573A\uFF1A\u5728\u4F60\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524 1 \u4E2A 0/500\u300C\u8367\u5149\u68D2\u300D\uFF08\u805A\u5149\u3001\u5FEB\u95EA\uFF0C\u5B88\u5907\u8868\u793A\u767B\u573A\uFF09\u3002",
    flavor: "\u8367\u5149\u68D2\u4E3E\u8D77\u6765\uFF0C\u8FD9\u8FB9\u8FD9\u8FB9\uFF01",
    icon: "\u2726"
  },
  {
    id: "yellow_stick_sea",
    name: "\u8367\u5149\u68D2\u4E4B\u6D77",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u5728\u4F60\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524 2 \u4E2A 0/500\u300C\u8367\u5149\u68D2\u300D\uFF08\u805A\u5149\u3001\u5FEB\u95EA\uFF0C\u5B88\u5907\u8868\u793A\u767B\u573A\uFF1B\u7A7A\u4F4D\u4E0D\u8DB3\u5219\u5C3D\u91CF\u53EC\u5524\uFF09\u3002",
    flavor: "\u8FD9\u4E00\u7247\u661F\u6D77\uFF0C\u662F\u53EA\u5C5E\u4E8E\u4ECA\u665A\u7684\u5E94\u63F4\u8272\u3002",
    icon: "\u2606"
  },
  {
    id: "yellow_rhythm",
    name: "\u8FDE\u51FB\u5F8B\u52A8",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u672C\u56DE\u5408 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\uFF08\u4ECD\u9700\u4E3A\u653B\u51FB\u8868\u793A\uFF09\u3002",
    flavor: "\u526F\u6B4C\u8FD8\u6CA1\u6709\u7ED3\u675F\u5462\uFF01",
    icon: "\u266A"
  },
  {
    id: "yellow_flash_live",
    name: "\u5FEB\u95EA Live",
    color: "yellow",
    scope: "color",
    type: "field",
    rarity: "SR",
    text: "\u4F60\u7684\u56DE\u5408\u6BCF\u56DE\u5408\u9996\u6B21\u653B\u51FB\u5BA3\u8A00\u65F6\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u628A\u821E\u53F0\u642C\u5230\u8857\u89D2\uFF0C\u8BA9\u6574\u5EA7\u57CE\u5E02\u4E00\u8D77\u5531\u3002",
    icon: "\u2600"
  },
  // ───────────── 苍 ─────────────
  {
    id: "blue_harmony_cheng",
    name: "\u548C\u58F0\xB7\u6F84",
    color: "blue",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 500,
    def: 2e3,
    keywords: ["spotlight"],
    text: "\u805A\u5149\u3002\u8C22\u5E55\uFF1A\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u53EA\u8981\u548C\u58F0\u8FD8\u5728\uFF0C\u821E\u53F0\u5C31\u4E0D\u4F1A\u503E\u659C\u3002",
    icon: "\u266A"
  },
  {
    id: "blue_gaze",
    name: "\u82CD\u8272\u89C6\u7EBF",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u4F7F 1 \u4E2A\u654C\u65B9\u89D2\u8272\u4F11\u6B62\uFF08\u76F4\u5230\u4F60\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF1B\u4E0D\u80FD\u653B\u51FB\u3001\u4E0D\u80FD\u5207\u6362\u8868\u793A\uFF09\uFF1B\u82E5\u5176\u4E3A\u653B\u51FB\u8868\u793A\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u522B\u6025\uFF0C\u5148\u628A\u547C\u5438\u653E\u6162\u3002",
    icon: "\u25C8"
  },
  {
    id: "blue_silence_requiem",
    name: "\u9759\u9ED8\u9547\u9B42\u66F2",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u7834\u574F 1 \u4E2A\u654C\u65B9\u5B88\u5907\u8868\u793A\u89D2\u8272\u3002",
    flavor: "\u6700\u5B89\u9759\u7684\u90A3\u4E2A\u5C0F\u8282\uFF0C\u5F80\u5F80\u6700\u950B\u5229\u3002",
    icon: "\u266B"
  },
  {
    id: "blue_tuning_room",
    name: "\u8C03\u97F3\u5BA4",
    color: "blue",
    scope: "color",
    type: "program",
    rarity: "N",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u63A7\u5236 2 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u6C14\u573A\u56DE\u590D 500 \u70B9\u3002",
    flavor: "\u518D\u6821\u51C6\u4E00\u6B21\uFF0C\u8BEF\u5DEE\u4E0D\u4F1A\u8D85\u8FC7\u534A\u62CD\u3002",
    icon: "\u25CE"
  },
  {
    id: "blue_bass_na",
    name: "\u9547\u573A\u8D1D\u65AF\xB7\u51EA",
    color: "blue",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1e3,
    def: 2500,
    text: "\u8C22\u5E55\uFF1A\u6C14\u573A\u56DE\u590D 1000 \u70B9\u3002",
    flavor: "\u98CE\u5E73\u6D6A\u9759\uFF0C\u662F\u56E0\u4E3A\u6709\u4EBA\u5B88\u4F4F\u4E86\u4F4E\u97F3\u3002",
    icon: "\u2669"
  },
  // ───────────── 堇 ─────────────
  {
    id: "purple_weird_actor_sho",
    name: "\u602A\u6F14\xB7\u5BB5",
    color: "purple",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1e3,
    def: 1500,
    text: "\u767B\u573A\uFF1A\u4ECE\u540E\u53F0\u968F\u673A\u5C06 1 \u5F20\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u5267\u672C\uFF1F\u6211\u66F4\u559C\u6B22\u5373\u5174\u53D1\u6325\u3002\u201D",
    icon: "\u2726"
  },
  {
    id: "purple_secret_deal",
    name: "\u79D8\u5BC6\u4EA4\u6613",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u5931\u53BB 1000 \u70B9\u6C14\u573A\uFF0C\u62BD 2 \u5F20\u724C\u3002",
    flavor: "\u5618\uFF0C\u8FD9\u6761\u6D88\u606F\u53EA\u544A\u8BC9\u4F60\u4E00\u4E2A\u4EBA\u3002",
    icon: "\u2727"
  },
  {
    id: "purple_finale_witch",
    name: "\u7EC8\u5E55\u9B54\u5973",
    color: "purple",
    scope: "color",
    type: "character",
    rarity: "SR",
    key: true,
    relay: 2,
    atk: 1500,
    def: 2e3,
    text: "\u4EA4\u63A5 2\u3002\u767B\u573A\uFF1A\u5206\u522B\u7834\u574F\u5BF9\u65B9\u573A\u4E0A\u821E\u53F0\u80FD\u529B\u6700\u9AD8\u548C\u821E\u53F0\u7ECF\u9A8C\u6700\u9AD8\u7684\u89D2\u8272\uFF08\u82E5\u4E3A\u540C\u4E00\u89D2\u8272\uFF0C\u53EA\u7834\u574F\u5176 1 \u4E2A\uFF09\u3002",
    flavor: "\u8C22\u5E55\u4E0D\u662F\u7ED3\u675F\uFF0C\u662F\u4E0B\u4E00\u573A\u602A\u6F14\u7684\u5F00\u573A\u3002",
    icon: "\u263D"
  },
  {
    id: "purple_twin_stand_in",
    name: "\u53CC\u751F\u66FF\u8EAB",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9 1 \u4E2A\u53CB\u65B9\u89D2\u8272\uFF1A\u5728\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524 1 \u4E2A\u300C\u66FF\u8EAB\u300DToken\uFF08\u821E\u53F0\u80FD\u529B / \u821E\u53F0\u7ECF\u9A8C\u4E0E\u5176\u5F53\u524D\u6570\u503C\u76F8\u540C\uFF0C\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u65E0\u6548\u679C\uFF09\u3002",
    flavor: "\u955C\u5B50\u91CC\u7684\u4EBA\uFF0C\u4E5F\u4F1A\u66FF\u4F60\u5B8C\u6210\u6F14\u51FA\u3002",
    icon: "\u2756"
  },
  {
    id: "purple_encore_song",
    name: "\u5B89\u53EF\u66F2",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u4ECE\u4F60\u7684\u540E\u53F0\u5C06 1 \u5F20\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u89C2\u4F17\u8FD8\u6CA1\u6709\u79BB\u573A\uFF0C\u90A3\u5C31\u518D\u6765\u4E00\u9996\u3002",
    icon: "\u266A"
  },
  // ───────────── 白 · 中立 Neutral ─────────────
  {
    id: "white_guest_star",
    name: "\u5BA2\u4E32\u5609\u5BBE",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 1e3,
    def: 1e3,
    text: "\u767B\u573A\uFF1A\u53E6 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +500\u3002",
    flavor: "\u8DEF\u8FC7\u4E00\u4E0B\uFF0C\u4E5F\u628A\u6C14\u6C1B\u62C9\u6EE1\u3002",
    icon: "\u2606"
  },
  {
    id: "white_universal_cheer",
    name: "\u4E07\u80FD\u5E94\u63F4",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u672C\u56DE\u5408 1 \u4E2A\u53CB\u65B9\u89D2\u8272 +500/+500\u3002",
    flavor: "\u4E0D\u7BA1\u8C01\u5728\u53F0\u4E0A\uFF0C\u5E94\u63F4\u90FD\u4E0D\u4F1A\u7F3A\u5E2D\u3002",
    icon: "\u273F"
  },
  {
    id: "white_stage_support",
    name: "\u573A\u52A1\u652F\u63F4",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u62BD 2 \u5F20\u724C\u3002",
    flavor: "\u770B\u4E0D\u89C1\u7684\u5E55\u540E\uFF0C\u624D\u662F\u6F14\u51FA\u7684\u5730\u57FA\u3002",
    icon: "\u271A"
  },
  {
    id: "white_daylight_theater",
    name: "\u6674\u663C\u5267\u573A",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "R",
    text: "\u4F60\u7684\u89D2\u8272\u4EE5\u5B88\u5907\u8868\u793A\u767B\u573A\u7684\u56DE\u5408\uFF0C\u4F60\u62BD 1 \u5F20\u724C\uFF08\u6BCF\u56DE\u5408 1 \u6B21\uFF09\u3002",
    flavor: "\u9633\u5149\u7A7F\u8FC7\u5929\u7A97\uFF0C\u6B63\u597D\u843D\u5728\u821E\u53F0\u4E2D\u592E\u3002",
    icon: "\u263C"
  },
  {
    id: "white_temp_sub",
    name: "\u4E34\u65F6\u66FF\u8865",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u5728\u4F60\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524 1 \u4E2A 500/1000\u300C\u66FF\u8865\u300D\uFF08\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u65E0\u6548\u679C\uFF09\u3002",
    flavor: "\u201C\u4EA4\u7ED9\u6211\u5427\uFF0C\u7AD9\u4F4D\u6211\u90FD\u8BB0\u597D\u4E86\uFF01\u201D",
    icon: "\u25C6"
  },
  // M1 演示牌组补足（让「同色 + 中立」的 40 张卡组可以合法组成）
  {
    id: "white_trainee_rin",
    name: "\u7EC3\u4E60\u751F\xB7\u94C3",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 1e3,
    def: 1e3,
    text: "\u6CA1\u6709\u7279\u6B8A\u6548\u679C\u3002",
    flavor: "\u6BCF\u4E00\u573A\u5927\u821E\u53F0\uFF0C\u90FD\u4ECE\u7EC3\u4E60\u5BA4\u7684\u7B2C\u4E00\u62CD\u5F00\u59CB\u3002",
    icon: "\u2724"
  },
  {
    id: "white_backstage_staff",
    name: "\u5E55\u540E Staff\xB7\u51DB",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 1500,
    text: "\u6CA1\u6709\u7279\u6B8A\u6548\u679C\u3002",
    flavor: "\u706F\u5149\u3001\u8033\u8FD4\u3001\u9EA6\u514B\u98CE\uFF0C\u5168\u90FD\u4EA4\u7ED9\u6211\u3002",
    icon: "\u2725"
  },
  {
    id: "white_rehearsal",
    name: "\u5F69\u6392\u65F6\u95F4",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u518D\u6765\u4E00\u904D\uFF0C\u8FD9\u6B21\u4E00\u5B9A\u66F4\u6574\u9F50\u3002",
    icon: "\u2662"
  },
  {
    id: "white_encore_call",
    name: "\u5B89\u53EF\u547C\u58F0",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u672C\u56DE\u5408 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u821E\u53F0\u80FD\u529B +1000\u3002",
    flavor: "\u201C\u5B89\u53EF\uFF01\u5B89\u53EF\uFF01\u5B89\u53EF\uFF01\u201D",
    icon: "\u266C"
  },
  // ═════════════ M2 扩展卡池（v0.4：中立 + 颜色通用 + 角色专属） ═════════════
  // ───────────── 白 · 中立（新增 7） ─────────────
  {
    id: "white_stage_novice",
    name: "\u821E\u53F0\u65B0\u624B\xB7\u5C0F\u6625",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 1500,
    def: 500,
    text: "\u6CA1\u6709\u7279\u6B8A\u6548\u679C\u3002",
    flavor: "\u7B2C\u4E00\u6B21\u7AD9\u4E0A\u5927\u821E\u53F0\uFF0C\u624B\u5FC3\u5168\u662F\u6C57\uFF0C\u4F46\u773C\u775B\u662F\u4EAE\u7684\u3002",
    icon: "\u2740"
  },
  {
    id: "white_light_crew",
    name: "\u706F\u5149\u7EC4\xB7\u8424",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 500,
    text: "\u767B\u573A\uFF1A\u82E5\u6B64\u5361\u4EE5\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u706F\u4EAE\u8D77\u6765\u7684\u90A3\u4E00\u79D2\uFF0C\u5C31\u662F\u6211\u5B58\u5728\u7684\u610F\u4E49\u3002",
    icon: "\u273A"
  },
  {
    id: "white_double_rehearsal",
    name: "\u8FDE\u756A\u5F69\u6392",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u62BD 1 \u5F20\u724C\uFF1B\u82E5\u4F60\u573A\u4E0A\u6709 2 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u518D\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u4E00\u904D\u4E0D\u591F\u5C31\u4E24\u904D\uFF0C\u4E24\u904D\u4E0D\u591F\u5C31\u901A\u5BB5\u3002",
    icon: "\u2662"
  },
  {
    id: "white_star_maker",
    name: "\u9020\u661F\u8BA1\u5212",
    color: "white",
    scope: "neutral",
    type: "program",
    rarity: "R",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u63A7\u5236 3 \u4E2A\u4EE5\u4E0A\u89D2\u8272\uFF0C\u6C14\u573A\u56DE\u590D 500 \u70B9\u3002",
    flavor: "\u628A\u4E09\u4E2A\u4EBA\u7684\u5149\u805A\u5728\u4E00\u8D77\uFF0C\u5C31\u80FD\u7167\u4EAE\u6574\u5EA7\u5267\u573A\u3002",
    icon: "\u2735"
  },
  {
    id: "white_stage_rig",
    name: "\u821E\u53F0\u88C5\u7F6E",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u9009\u62E9 1 \u4E2A\u53CB\u65B9\u89D2\u8272\uFF1A\u672C\u56DE\u5408\u5176\u821E\u53F0\u7ECF\u9A8C +1000\uFF0C\u7136\u540E\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u5347\u964D\u53F0\u3001\u5E72\u51B0\u673A\u3001\u65CB\u8F6C\u706F\u2014\u2014\u5168\u90FD\u5C31\u4F4D\uFF01",
    icon: "\u2699"
  },
  {
    id: "white_mc_chan",
    name: "\u4E32\u573A MC\xB7\u5C0F\u6EE1",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "R",
    atk: 500,
    def: 500,
    text: "\u767B\u573A\uFF1A\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u63A5\u4E0B\u6765\u7684\u65F6\u95F4\uFF0C\u4EA4\u7ED9\u6211\u6765\u6696\u573A\u5427\uFF01\u201D",
    icon: "\u266C"
  },
  {
    id: "white_gala_stage",
    name: "\u5E86\u5178\u821E\u53F0",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "R",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u672C\u56DE\u5408\u4F60\u8FDB\u884C\u8FC7\u5E38\u89C4\u767B\u573A\uFF0C\u6C14\u573A\u56DE\u590D 500 \u70B9\u3002",
    flavor: "\u5F69\u5E26\u843D\u4E0B\uFF0C\u638C\u58F0\u54CD\u8D77\uFF0C\u4ECA\u665A\u8C01\u90FD\u4E0D\u4F1A\u63D0\u524D\u79BB\u5E2D\u3002",
    icon: "\u273A"
  },
  // ───────────── 桃 通用（3） ─────────────
  {
    id: "red_cheer_squad",
    name: "\u5E94\u63F4\u56E2\xB7\u54B2",
    color: "red",
    scope: "color",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 1500,
    text: "\u767B\u573A\uFF1A\u82E5\u4F60\u573A\u4E0A\u6709\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u5E94\u63F4\u8272\u662F\u6843\u8272\uFF0C\u53E3\u53F7\u662F\u201C\u6700\u559C\u6B22\u4F60\u4E86\u201D\uFF01",
    icon: "\u273F"
  },
  {
    id: "red_heartbeat",
    name: "\u5FC3\u8DF3\u8282\u62CD",
    color: "red",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u6C14\u573A\u56DE\u590D 500 \u70B9\uFF1B\u672C\u56DE\u5408 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u821E\u53F0\u80FD\u529B +500\u3002",
    flavor: "\u6026\u3001\u6026\u3001\u6026\u2014\u2014\u548C\u4F60\u7684\u5FC3\u8DF3\u540C\u4E00\u4E2A\u901F\u5EA6\u3002",
    icon: "\u2661"
  },
  {
    id: "red_ribbon_stage",
    name: "\u5F69\u5E26\u821E\u53F0",
    color: "red",
    scope: "color",
    type: "program",
    rarity: "R",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u6709\u5E26 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u5E76\u4E3A\u8FD9\u5F20\u5361\u653E\u7F6E 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\u3002",
    flavor: "\u6BCF\u4E00\u6839\u5F69\u5E26\uFF0C\u90FD\u7CFB\u7740\u4E00\u53E5\u6CA1\u8BF4\u51FA\u53E3\u7684\u52A0\u6CB9\u3002",
    icon: "\u2727"
  },
  // ───────────── 桃 通用（追加：原星野 灯专属 4 张并入）（4） ─────────────
  {
    id: "akari_solo_spotlight",
    name: "\u706F\xB7\u805A\u5149\u72EC\u5531",
    color: "red",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1500,
    def: 1e3,
    text: "\u767B\u573A\uFF1A\u7ED9\u81EA\u5DF1\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08\u6BCF\u540D\u89D2\u8272\u6700\u591A 3 \u679A\uFF09\u3002",
    flavor: "\u201C\u805A\u5149\u706F\u53EA\u6253\u5728\u6211\u4E00\u4E2A\u4EBA\u8EAB\u4E0A\u2026\u2026\u90A3\u4E5F\u4E0D\u80FD\u8F93\uFF01\u201D",
    icon: "\u2661"
  },
  {
    id: "akari_sweet_encore",
    name: "\u706F\xB7\u751C\u5FC3\u5B89\u53EF",
    color: "red",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9 1 \u4E2A\u5E26 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272\uFF1A\u672C\u56DE\u5408\u5176\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\uFF0C\u4E14\u821E\u53F0\u80FD\u529B +500\u3002",
    flavor: "\u201C\u518D\u5531\u4E00\u9996\uFF01\u2026\u2026\u53EA\u7ED9\u4F60\u4EEC\u54E6\u3002\u201D",
    icon: "\u2665"
  },
  {
    id: "akari_heart_stage",
    name: "\u706F\xB7\u5FC3\u8DF3\u821E\u53F0",
    color: "red",
    scope: "color",
    type: "field",
    rarity: "SR",
    text: "\u4F60\u7ED9\u89D2\u8272\u653E\u7F6E\u559D\u5F69\u6807\u8BB0\u65F6\uFF0C\u82E5\u8BE5\u89D2\u8272\u56E0\u6B64\u8FBE\u5230 2 \u679A\uFF0C\u62BD 1 \u5F20\u724C\uFF08\u6BCF\u56DE\u5408 1 \u6B21\uFF09\u3002",
    flavor: "\u5F53\u4E24\u9897\u5FC3\u53E0\u5728\u4E00\u8D77\uFF0C\u821E\u53F0\u5C31\u4F1A\u4EAE\u8D77\u6765\u3002",
    icon: "\u2727"
  },
  {
    id: "akari_first_live",
    name: "\u706F\xB7\u6700\u521D\u7684\u821E\u53F0",
    color: "red",
    scope: "color",
    type: "character",
    rarity: "SR",
    atk: 1500,
    def: 1500,
    text: "\u767B\u573A\uFF1A\u82E5\u4F60\u573A\u4E0A\u6709\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u6C14\u573A\u56DE\u590D 1000 \u70B9\u3002",
    flavor: "\u90A3\u5929\u7684\u638C\u58F0\u4E0D\u5927\uFF0C\u5374\u8DB3\u591F\u8BA9\u5979\u8BB0\u4E00\u8F88\u5B50\u3002",
    icon: "\u2726"
  },
  // ───────────── 桃 通用扩充：指示物 × 标记 × 卡间配合（4 张） ─────────────
  {
    id: "red_counter_stage",
    name: "\u805A\u5149\u6307\u6325\u53F0",
    color: "red",
    scope: "color",
    type: "program",
    rarity: "N",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u573A\u4E0A\u6709\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u4E3A\u8FD9\u5F20\u5361\u653E\u7F6E 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF08\u6BCF\u4E2A\u6307\u793A\u7269\u4F7F\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u89D2\u8272\u821E\u53F0\u80FD\u529B\u4E0E\u821E\u53F0\u7ECF\u9A8C +100\uFF09\u3002",
    flavor: "\u53F0\u4E0A\u7684\u5149\u68D2\u4E3E\u8D77\u591A\u5C11\uFF0C\u6307\u6325\u53F0\u4E0A\u7684\u8BA1\u6570\u5C31\u8DF3\u52A8\u591A\u5C11\u3002",
    icon: "\u266B"
  },
  {
    id: "red_baton_touch",
    name: "\u5E94\u63F4\u4F20\u9012",
    color: "red",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9 1 \u4E2A\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272\uFF0C\u79FB\u9664\u5176 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF0C\u518D\u7ED9\u53E6 1 \u4E2A\u672A\u8FBE\u5230\u4E0A\u9650\u7684\u53CB\u65B9\u89D2\u8272\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\u3002\u82E5\u88AB\u79FB\u9664\u7684\u89D2\u8272\u56E0\u6B64\u4E0D\u518D\u6301\u6709\u559D\u5F69\u6807\u8BB0\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u8FD9\u6839\u8367\u5149\u68D2\u5148\u501F\u4F60\u2014\u2014\u5531\u5230\u9AD8\u6F6E\u65F6\u518D\u8FD8\u7ED9\u6211\u4EEC\uFF01\u201D",
    icon: "\u2194"
  },
  {
    id: "red_counter_bloom",
    name: "\u8367\u5149\u82B1\u6D77",
    color: "red",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u89D2\u8272\uFF0C\u4F7F\u5176\u76F4\u5230\u56DE\u5408\u7ED3\u675F\u83B7\u5F97\u7B49\u540C\u4E8E\u4F60\u573A\u4E0A\u559D\u5F69\u6807\u8BB0\u4E0E\u559D\u5F69\u6307\u793A\u7269\u5408\u8BA1\u6570\u91CF \xD7 200 \u7684\u821E\u53F0\u80FD\u529B\uFF0C\u5E76\u76F4\u5230\u56DE\u5408\u7ED3\u675F\u83B7\u5F97\u8FF7\u4EBA\u3002",
    flavor: "\u79EF\u84C4\u4E86\u6574\u665A\u7684\u8367\u5149\u8272\u6D6A\uFF0C\u5728\u8FD9\u4E00\u5C0F\u8282\u4E00\u9F50\u76DB\u653E\u3002",
    icon: "\u2740"
  },
  {
    id: "red_maestro_rio",
    name: "\u6307\u6325\u5BB6\xB7\u68A8\u7EEA",
    color: "red",
    scope: "color",
    type: "character",
    rarity: "SR",
    activate: true,
    atk: 1200,
    def: 1400,
    text: "\u53D1\u52A8\uFF1A\u6458\u9664\u5DF1\u65B9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u7684 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF0C\u6539\u4E3A\u4F60\u573A\u4E0A 1 \u5F20\u8282\u76EE\u6CD5\u672F\u653E\u7F6E 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF08\u82E5\u6CA1\u6709\u8282\u76EE\u6CD5\u672F\uFF0C\u6539\u4E3A\u62BD 1 \u5F20\u724C\uFF09\u3002\u82E5\u653E\u7F6E\u540E\u4F60\u573A\u4E0A\u8282\u76EE\u7684\u559D\u5F69\u6307\u793A\u7269\u5408\u8BA1\u4E0D\u5C11\u4E8E 4 \u4E2A\uFF0C\u518D\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u628A\u96F6\u6563\u7684\u638C\u58F0\u6536\u62E2\u5230\u6307\u6325\u68D2\u4E0A\u6765\u2014\u2014\u542C\u6211\u4E0B\u4E00\u4E2A\u5C0F\u8282\uFF01\u201D",
    icon: "\u266C"
  },
  // ───────────── 桃 和泉 渚 专属（8） ─────────────
  {
    id: "nagisa_cook",
    name: "\u53A8\u5A18-\u548C\u6CC9\u6E1A",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "character",
    rarity: "SR",
    relay: 1,
    atk: 1800,
    def: 600,
    text: "\u767B\u573A\uFF1A\u9009\u62E9\u4E24\u6B21\uFF1A\u4E3A\u81EA\u8EAB\u6DFB\u52A0 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF0C\u6216\u4F7F\u6211\u65B9\u5076\u50CF\u56DE\u590D 800 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u591A\u5403\u4E00\u70B9\u2014\u2014\u4ECA\u5929\u4E5F\u8981\u5728\u821E\u53F0\u4E0A\u53D1\u5149\u3002\u201D",
    icon: "\u2668"
  },
  {
    id: "nagisa_moonlit_pool",
    name: "\u6708\u4E0B\u6F6D-\u548C\u6CC9\u6E1A",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "character",
    rarity: "SR",
    atk: 1e3,
    def: 1e3,
    text: "\u8FD9\u5F20\u5361\u88AB\u6DFB\u52A0\u559D\u5F69\u6807\u8BB0\u65F6\u989D\u5916\u83B7\u5F97 +100/+100\uFF1B\u8FD9\u5F20\u5361\u53D7\u5230\u559D\u5F69\u6307\u793A\u7269\u7684\u589E\u76CA\u7FFB\u500D\u3002",
    flavor: "\u201C\u6708\u4EAE\u843D\u8FDB\u6F6D\u6C34\u7684\u58F0\u97F3\uFF0C\u50CF\u6781\u4E86\u4ED6\u4EBA\u7684\u5584\u610F\u3002\u201D",
    icon: "\u263D"
  },
  {
    id: "nagisa_moon_reflection",
    name: "\u6620\u6708-\u548C\u6CC9\u6E1A",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "character",
    rarity: "R",
    activate: true,
    atk: 400,
    def: 1200,
    text: "\u53D1\u52A8\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u5F20\u8282\u76EE\u6CD5\u672F\uFF0C\u4E3A\u5176\u653E\u7F6E 1 \u679A\u559D\u5F69\u6307\u793A\u7269\u3002",
    flavor: "\u201C\u6C34\u9762\u4E0A\u7684\u6708\u4EAE\u4E0D\u662F\u5047\u7684\u2014\u2014\u5B83\u4E5F\u5728\u8BA4\u771F\u53D1\u4EAE\u3002\u201D",
    icon: "\u25D0"
  },
  {
    id: "nagisa_underwater_stage",
    name: "\u6C34\u4E0B\u821E\u53F0-\u548C\u6CC9\u6E1A",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "character",
    rarity: "UR",
    key: true,
    relay: 3,
    relayCheerSubstitute: true,
    maxMarks: 5,
    keywords: ["charm"],
    atk: 3e3,
    def: 3e3,
    text: "\u8FF7\u4EBA\u3002\u4EA4\u63A5 3\uFF08\u4E5F\u53EF\u4EE5\u5C06 2 \u679A\u559D\u5F69\u6807\u8BB0\u6216\u559D\u5F69\u6307\u793A\u7269\u5F53\u4F5C 1 \u4E2A\u4EA4\u63A5\u7D20\u6750\u4F7F\u7528\uFF09\u3002\u8FD9\u5F20\u5361\u53EF\u4EE5\u88AB\u653E\u7F6E\u6700\u591A 5 \u4E2A\u559D\u5F69\u6807\u8BB0\u3002",
    flavor: "\u201C\u706F\u5149\u6C89\u5165\u6C34\u5E95\uFF0C\u559D\u5F69\u5374\u6D6E\u4E0A\u6765\u2014\u2014\u8FD9\u4E00\u6B21\uFF0C\u6362\u6211\u6765\u56DE\u5E94\u5927\u5BB6\u3002\u201D",
    icon: "\u2756"
  },
  {
    id: "nagisa_thanks_day",
    name: "\u62A5\u6069\u4E0E\u5165\u804C\u65E5",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u4ECE\u5361\u7EC4\u5C06 1 \u5F20\u540D\u5B57\u4E2D\u5E26\u6709\u300C\u548C\u6CC9\u6E1A\u300D\u7684\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF0C\u7136\u540E\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u5165\u804C\u8D44\u6599\u7684\u7B2C\u4E00\u9875\uFF0C\u5199\u6EE1\u4E86\u8981\u611F\u8C22\u7684\u540D\u5B57\u3002\u201D",
    icon: "\u273F"
  },
  {
    id: "nagisa_confluence",
    name: "\u6C47\u6D41",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "instant",
    rarity: "R",
    text: "\u4ECE\u5361\u7EC4\u5C06 1 \u5F20\u8BB0\u8FF0\u6709\u300C\u559D\u5F69\u6807\u8BB0\u300D\u6216\u300C\u559D\u5F69\u6307\u793A\u7269\u300D\u7684\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u6BCF\u4E00\u6761\u7EC6\u5C0F\u7684\u5584\u610F\uFF0C\u6700\u540E\u90FD\u4F1A\u6D41\u5230\u540C\u4E00\u7247\u821E\u53F0\u3002\u201D",
    icon: "\u2248"
  },
  {
    id: "nagisa_gentle_meeting",
    name: "\u6E29\u67D4\u7684\u76F8\u9047",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u5F20\u8282\u76EE\u6CD5\u672F\uFF0C\u4E3A\u5176\u653E\u7F6E 1 \u679A\u559D\u5F69\u6307\u793A\u7269\uFF1B\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 500 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u90A3\u5929\u4F60\u9012\u6765\u7684\u90A3\u7897\u70ED\u6C64\uFF0C\u6211\u4E00\u76F4\u8BB0\u5F97\u3002\u201D",
    icon: "\u2661"
  },
  {
    id: "nagisa_turn_light",
    name: "\u56DE\u8F6C\u5149\u6D41",
    color: "red",
    scope: "character",
    heroId: "hero_nagisa",
    type: "program",
    rarity: "SR",
    activate: true,
    text: "\u53D1\u52A8\uFF1A\u9009\u62E9 1 \u9879\uFF1A\u4E3A 1 \u4E2A\u6211\u65B9\u89D2\u8272\u6DFB\u52A0 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF1B\u6216\u6458\u9664 1 \u679A\u6211\u65B9\u89D2\u8272\u7684\u559D\u5F69\u6807\u8BB0\uFF0C\u4E3A\u8FD9\u5F20\u5361\u6DFB\u52A0 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\u3002",
    flavor: "\u201C\u5149\u8F6C\u4E86\u4E00\u5708\uFF0C\u53C8\u56DE\u5230\u5927\u5BB6\u624B\u91CC\u3002\u201D",
    icon: "\u21BB"
  },
  // ───────────── 橙 通用（3） ─────────────
  {
    id: "yellow_step_dancer",
    name: "\u8DC3\u52A8\u821E\u8005\xB7\u5C0F\u6B65",
    color: "yellow",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1e3,
    def: 500,
    keywords: ["haste"],
    text: "\u901F\u6F14\u3002\u767B\u573A\uFF1A\u82E5\u4F60\u672C\u56DE\u5408\u6709\u5176\u4ED6\u89D2\u8272\u653B\u51FB\u8FC7\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u4E00\u6B65\u3001\u4E24\u6B65\u3001\u4E09\u6B65\u2014\u2014\u8FFD\u4E0A\u6211\u7684\u8282\u594F\uFF01",
    icon: "\u2727"
  },
  {
    id: "yellow_encore_beat",
    name: "\u5B89\u53EF\u8282\u62CD",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "SR",
    text: "\u672C\u56DE\u5408 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u821E\u53F0\u80FD\u529B +500\uFF0C\u4E14\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\u3002",
    flavor: "\u62CD\u624B\u58F0\u518D\u54CD\u4E00\u70B9\uFF0C\u526F\u6B4C\u8FD8\u80FD\u518D\u98D9\u4E00\u6B21\uFF01",
    icon: "\u266A"
  },
  {
    id: "yellow_afterglow",
    name: "\u4F59\u97F5\u821E\u53F0",
    color: "yellow",
    scope: "color",
    type: "program",
    rarity: "R",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u672C\u56DE\u5408\u6709\u53CB\u65B9\u89D2\u8272\u653B\u51FB\u8FC7\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u6563\u573A\u4E4B\u540E\uFF0C\u8033\u8FB9\u7684\u8282\u62CD\u8FD8\u505C\u4E0D\u4E0B\u6765\u3002",
    icon: "\u2606"
  },
  // ───────────── 橙 原桃井 律专属转入通用（4） ─────────────
  {
    id: "ritsu_opening_dance",
    name: "\u5F8B\xB7\u5F00\u573A\u821E",
    color: "yellow",
    scope: "color",
    type: "character",
    rarity: "SR",
    atk: 1500,
    def: 500,
    keywords: ["haste"],
    text: "\u901F\u6F14\u3002\u767B\u573A\uFF1A\u5728\u4F60\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524 1 \u4E2A 0/500\u300C\u8367\u5149\u68D2\u300D\uFF08\u805A\u5149\u3001\u5FEB\u95EA\uFF0C\u5B88\u5907\u8868\u793A\u767B\u573A\uFF09\u3002",
    flavor: "\u201C\u97F3\u4E50\u8D77\u2014\u2014\u5927\u5BB6\uFF0C\u8DDF\u6211\u4E00\u8D77\u8DF3\uFF01\u201D",
    icon: "\u2605"
  },
  {
    id: "ritsu_double_encore",
    name: "\u5F8B\xB7\u4E8C\u6BB5\u5B89\u53EF",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9 1 \u4E2A\u53CB\u65B9\u89D2\u8272\uFF1A\u672C\u56DE\u5408\u5176\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\uFF1B\u82E5\u5B83\u662F\u901F\u6F14\u89D2\u8272\uFF0C\u518D +500 \u821E\u53F0\u80FD\u529B\u3002",
    flavor: "\u201C\u5B89\u53EF\u4E00\u6B21\u4E0D\u591F\uFF0C\u90A3\u5C31\u518D\u6765\u4E00\u6B21\uFF01\u201D",
    icon: "\u266B"
  },
  {
    id: "ritsu_wave",
    name: "\u5F8B\xB7\u4EBA\u6D6A",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u5728\u4F60\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524\u6700\u591A 2 \u4E2A 0/500\u300C\u8367\u5149\u68D2\u300D\uFF08\u805A\u5149\u3001\u5FEB\u95EA\uFF0C\u5B88\u5907\u8868\u793A\u767B\u573A\uFF09\uFF1B\u82E5\u4F60\u573A\u4E0A\u6709 3 \u4E2A\u4EE5\u4E0A\u805A\u5149\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u5DE6\u8FB9\u7684\u670B\u53CB\uFF01\u53F3\u8FB9\u7684\u670B\u53CB\uFF01\u4E00\u8D77\u2014\u2014\u4E3E\u8D77\u6765\uFF01\u201D",
    icon: "\u2606"
  },
  {
    id: "ritsu_center_stage",
    name: "\u5F8B\xB7\u5168\u573A\u7126\u70B9",
    color: "yellow",
    scope: "color",
    type: "field",
    rarity: "SR",
    text: "\u53CC\u65B9\u573A\u4E0A\u7684\u901F\u6F14\u6216\u5FEB\u95EA\u89D2\u8272\u653B\u51FB\u65F6\uFF0C\u8BE5\u89D2\u8272\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +1000\u3002",
    flavor: "\u53EA\u8981\u5979\u7AD9\u4E0A\u53BB\uFF0C\u6574\u4E2A\u4F1A\u573A\u7684\u8282\u62CD\u90FD\u4F1A\u8DDF\u7740\u5979\u8D70\u3002",
    icon: "\u2600"
  },
  // ───────────── 橙 通用扩充：超模单卡 × 临时单位（4 张） ─────────────
  {
    id: "yellow_flash_star",
    name: "\u4E00\u77AC\u5DE8\u661F\xB7\u70C1",
    color: "yellow",
    scope: "color",
    type: "character",
    rarity: "N",
    atk: 1700,
    def: 600,
    keywords: ["haste"],
    text: "\u901F\u6F14\u3002\u6B64\u5361\u5728\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09\u3002",
    flavor: "\u50CF\u6D41\u661F\u4E00\u6837\u77ED\u6682\u5730\u5212\u8FC7\u821E\u53F0\uFF0C\u4F46\u90A3\u4E00\u77AC\u95F4\u8DB3\u591F\u8000\u773C\u3002",
    icon: "\u26A1"
  },
  {
    id: "yellow_temp_troupe",
    name: "\u4E34\u65F6\u73ED\u5E95",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u5728\u5DF1\u65B9\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524 1 \u4E2A\u300C\u4F34\u821E\u66FF\u8EAB\u300D\u4E34\u65F6\u5355\u4F4D\uFF081500/500\uFF0C\u901F\u6F14\uFF0C\u653B\u51FB\u8868\u793A\u767B\u573A\uFF0C\u5728\u4F60\u7684\u4E0B\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\u9000\u573A\u6D88\u5931\uFF0C\u975E\u7834\u574F\uFF09\uFF1B\u82E5\u53EC\u5524\u540E\u4F60\u573A\u4E0A\u4EC5\u6709\u8FD9 1 \u4E2A\u5355\u4F4D\uFF0C\u518D\u53EC\u5524 1 \u4E2A\u3002",
    flavor: "\u201C\u5C3D\u7BA1\u4E0A\u53F0\uFF01\u524D\u6392\u52A8\u4F5C\u66FF\u4F60\u4EEC\u6392\u597D\u4E86\uFF01\u201D",
    icon: "\u266F"
  },
  {
    id: "yellow_overlimit_rei",
    name: "\u8D85\u9650\u9F13\u624B\xB7\u70C8",
    color: "yellow",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 2e3,
    def: 1300,
    text: "\u767B\u573A\uFF1A\u5DF1\u65B9\u5076\u50CF\u5931\u53BB 800 \u70B9\u6C14\u573A\u3002",
    flavor: "\u9F13\u69CC\u843D\u4E0B\u7684\u4E00\u523B\uFF0C\u8FDE\u81EA\u5DF1\u7684\u5FC3\u8DF3\u90FD\u5FEB\u4E86\u534A\u62CD\u3002",
    icon: "\u25C8"
  },
  {
    id: "yellow_overdrive_queen",
    name: "\u8D85\u9891\u4E3B\u5531\xB7\u714C",
    color: "yellow",
    scope: "color",
    type: "character",
    rarity: "SR",
    relay: 1,
    activate: true,
    atk: 2e3,
    def: 2100,
    text: "\u4EA4\u63A5 1\u3002\u767B\u573A\uFF1A\u5728\u5DF1\u65B9\u7A7A\u7684\u89D2\u8272\u4F4D\u53EC\u5524 1 \u4E2A 500/800\u300C\u4F34\u821E\u66FF\u8EAB\u300D\u4E34\u65F6\u5355\u4F4D\uFF08\u805A\u5149\u3001\u5B88\u5907\u8868\u793A\uFF0C\u5728\u4F60\u7684\u4E0B\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\u9000\u573A\u6D88\u5931\uFF09\u3002\u53D1\u52A8\uFF1A\u5C06\u5DF1\u65B9\u573A\u4E0A\u53E6 1 \u4E2A\u89D2\u8272\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09\uFF0C\u672C\u56DE\u5408\u6B64\u5361\u821E\u53F0\u80FD\u529B +1500 \u5E76\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\u3002",
    flavor: "\u201C\u628A\u706F\u5149\u518D\u63A8\u9AD8\u4E24\u6863\u2014\u2014\u6211\u7684\u5C0F\u5B87\u5B99\u8FD8\u8FDC\u8FDC\u6CA1\u6709\u5230\u6781\u9650\uFF01\u201D",
    icon: "\u272A"
  },
  // ───────────── 橙 通用再扩充：献祭换气场与团队舞台经验（2 张 SR） ─────────────
  {
    id: "yellow_sr_sac_heal",
    name: "\u6FC0\u6602\u5171\u9E23",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "SR",
    text: "\u5C06\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09\uFF0C\u4E3A\u5DF1\u65B9\u5076\u50CF\u6062\u590D\u7B49\u540C\u4E8E\u5176\u539F\u672C\u821E\u53F0\u80FD\u529B\u6570\u503C\u7684\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF1B\u539F\u672C\u6570\u503C\u53D6\u5361\u7247\u5B9A\u4E49\u6570\u503C\uFF0C\u4E0D\u542B\u52A0\u6210\uFF09\u3002",
    flavor: "\u628A\u79EF\u84C4\u5728\u55D3\u5B50\u91CC\u7684\u70ED\u5EA6\uFF0C\u5168\u90E8\u4EA4\u8FD8\u7ED9\u821E\u53F0\u4E0B\u7684\u4EBA\u3002",
    icon: "\u266A"
  },
  {
    id: "yellow_sr_sac_def",
    name: "\u540C\u9891\u5171\u632F",
    color: "yellow",
    scope: "color",
    type: "instant",
    rarity: "SR",
    text: "\u5C06\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09\uFF0C\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u89D2\u8272\u7684\u821E\u53F0\u7ECF\u9A8C\u589E\u52A0\u7B49\u540C\u4E8E\u5176\u539F\u672C\u821E\u53F0\u80FD\u529B\u4E00\u534A\uFF08\u5411\u4E0B\u53D6\u6574\uFF09\u7684\u6570\u503C\uFF08\u6C38\u4E45\u52A0\u6210\uFF1B\u539F\u672C\u6570\u503C\u53D6\u5361\u7247\u5B9A\u4E49\u6570\u503C\uFF0C\u4E0D\u542B\u52A0\u6210\uFF09\u3002",
    flavor: "\u4E00\u4E2A\u4EBA\u9000\u540E\u534A\u6B65\uFF0C\u6574\u652F\u961F\u4F0D\u7684\u8282\u62CD\u53CD\u800C\u66F4\u7A33\u4E86\u3002",
    icon: "\u266B"
  },
  // ───────────── 苍 通用（3） ─────────────
  {
    id: "blue_accompanist_shiori",
    name: "\u4F34\u594F\u8005\xB7\u8BD7\u7EC7",
    color: "blue",
    scope: "color",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 1500,
    text: "\u767B\u573A\uFF1A\u82E5\u4F60\u63A7\u5236\u5176\u4ED6\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u7AD9\u5728\u961F\u4F0D\u6700\u540E\u9762\uFF0C\u624D\u80FD\u770B\u6E05\u6574\u4E2A\u58F0\u90E8\u3002",
    icon: "\u2669"
  },
  {
    id: "blue_cool_judgment",
    name: "\u51B7\u9759\u5224\u65AD",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u4F7F 1 \u4E2A\u654C\u65B9\u653B\u51FB\u8868\u793A\u89D2\u8272\u4F11\u6B62\uFF08\u76F4\u5230\u4F60\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF09\uFF1B\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u8D8A\u662F\u55A7\u95F9\u7684\u573A\u5408\uFF0C\u8D8A\u9700\u8981\u6709\u4EBA\u6309\u4E0B\u6682\u505C\u952E\u3002",
    icon: "\u25C8"
  },
  {
    id: "blue_cool_style",
    name: "\u82CD\u4E4B\u7F8E\u5B66",
    color: "blue",
    scope: "color",
    type: "program",
    rarity: "R",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u63A7\u5236 2 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u8FDB\u653B\u4E0D\u662F\u552F\u4E00\u7684\u6B63\u786E\u7B54\u6848\u3002",
    icon: "\u25CE"
  },
  // ───────────── 苍 通用（含原蓝色偶像专属并入 4 张，共 12 张） ─────────────
  {
    id: "mio_tuning_fork",
    name: "\u6FAA\xB7\u97F3\u53C9",
    color: "blue",
    scope: "color",
    type: "character",
    rarity: "SR",
    atk: 1e3,
    def: 2e3,
    text: "\u767B\u573A\uFF1A\u67E5\u770B\u724C\u5E93\u9876 2 \u5F20\uFF0C\u9009 1 \u5F20\u52A0\u5165\u624B\u724C\uFF0C\u53E6 1 \u5F20\u7F6E\u4E8E\u724C\u5E93\u5E95\u3002",
    flavor: "\u201C\u5148\u542C\u4E00\u4E0B A \u97F3\u2026\u2026\u597D\uFF0C\u73B0\u5728\u53EF\u4EE5\u5F00\u59CB\u4E86\u3002\u201D",
    icon: "\u266A"
  },
  {
    id: "mio_cool_encore",
    name: "\u6FAA\xB7\u51B7\u9759\u8C22\u5E55",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u7834\u574F 1 \u4E2A\u654C\u65B9\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF1B\u82E5\u4F60\u63A7\u5236 2 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u7ED3\u675F\u5F97\u5E72\u51C0\u5229\u843D\uFF0C\u624D\u4E0D\u4F1A\u7559\u4E0B\u591A\u4F59\u7684\u4F59\u97F3\u3002\u201D",
    icon: "\u266B"
  },
  {
    id: "mio_keyboard_duo",
    name: "\u6FAA\xB7\u53CC\u4EBA\u952E\u76D8",
    color: "blue",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1500,
    def: 1500,
    text: "\u767B\u573A\uFF1A\u82E5\u4F60\u63A7\u5236\u5176\u4ED6\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u672C\u56DE\u5408\u6B64\u5361\u821E\u53F0\u7ECF\u9A8C +1000\u3002",
    flavor: "\u4E24\u53F0\u952E\u76D8\u53E0\u5728\u4E00\u8D77\uFF0C\u548C\u58F0\u5C31\u6709\u4E86\u539A\u5EA6\u3002",
    icon: "\u2669"
  },
  {
    id: "mio_etude",
    name: "\u6FAA\xB7\u7EC3\u4E60\u66F2",
    color: "blue",
    scope: "color",
    type: "program",
    rarity: "SR",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u63A7\u5236 3 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u6C14\u573A\u56DE\u590D 1000 \u70B9\u3002",
    flavor: "\u540C\u4E00\u4E2A\u4E50\u53E5\u91CD\u590D\u4E00\u5343\u904D\uFF0C\u5C31\u6210\u4E86\u672C\u80FD\u3002",
    icon: "\u25CE"
  },
  // ───────────── 苍 通用扩充：法术配合 × 效果伤害（4 张） ─────────────
  {
    id: "blue_spell_pulse",
    name: "\u82CD\u84DD\u8109\u51B2",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u51CF\u5C11\u5BF9\u65B9 200 \u70B9\u6C14\u573A\u3002\u82E5\u8FD9\u5F20\u724C\u662F\u4F60\u672C\u56DE\u5408\u81EA\u5DF1\u6253\u51FA\u7684\u7B2C 2\u30013 \u6216 5 \u5F20\u724C\uFF0C\u6539\u4E3A\u51CF\u5C11\u5BF9\u65B9 500 \u70B9\u6C14\u573A\u5E76\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u7B2C\u4E00\u9053\u58F0\u6CE2\u8BD5\u63A2\u6C34\u9762\uFF0C\u7B2C\u4E8C\u9053\u4FBF\u4F1A\u6FC0\u8D77\u56DE\u54CD\u3002",
    icon: "\u2248"
  },
  {
    id: "blue_spell_singer",
    name: "\u548F\u5531\u8005\xB7\u6D9F",
    color: "blue",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1e3,
    def: 1500,
    text: "\u6BCF\u5F53\u4F60\u4F7F\u7528 1 \u5F20\u5373\u5174\u6CD5\u672F\u5361\u65F6\uFF08\u5176\u6548\u679C\u7ED3\u7B97\u540E\uFF09\uFF1A\u51CF\u5C11\u5BF9\u65B9\u5076\u50CF 200 \u70B9\u6C14\u573A\u3002",
    flavor: "\u5979\u8F7B\u58F0\u54FC\u51FA\u4E0B\u4E00\u6BB5\u65CB\u5F8B\uFF0C\u7A7A\u6C14\u4FBF\u8DDF\u7740\u6CDB\u8D77\u6D9F\u6F2A\u3002",
    icon: "\u2669"
  },
  {
    id: "blue_resonance_studio",
    name: "\u5171\u9E23\u8C03\u5F8B\u5BA4",
    color: "blue",
    scope: "color",
    type: "program",
    rarity: "R",
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u672C\u56DE\u5408\u4F7F\u7528\u8FC7\u81F3\u5C11 2 \u5F20\u5373\u5174\u6CD5\u672F\uFF0C\u51CF\u5C11\u5BF9\u65B9\u5076\u50CF 400 \u70B9\u6C14\u573A\u5E76\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u4E0D\u540C\u66F2\u8C03\u7684\u58F0\u6CE2\u5728\u540C\u4E00\u9762\u5899\u4E0A\u4EA4\u6C47\uFF0C\u4F1A\u649E\u51FA\u610F\u6599\u4E4B\u5916\u7684\u548C\u58F0\u3002",
    icon: "\u223F"
  },
  {
    id: "blue_arcane_burst",
    name: "\u82CD\u84DD\u8F70\u9E23",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "SR",
    text: "\u51CF\u5C11\u5BF9\u65B9\u5076\u50CF\u300C300 \xD7 \u4F60\u672C\u56DE\u5408\u4F7F\u7528\u8FC7\u7684\u5373\u5174\u6CD5\u672F\u79CD\u7C7B\u6570\uFF08\u540C\u540D\u53EA\u8BA1 1 \u5F20\uFF0C\u542B\u521A\u65BD\u653E\u7684\u8FD9\u5F20\uFF09\u300D\u70B9\u6C14\u573A\u3002",
    flavor: "\u6240\u6709\u94FA\u57AB\u8FC7\u7684\u4E50\u53E5\uFF0C\u90FD\u53EA\u4E3A\u6700\u540E\u8FD9\u4E00\u58F0\u8F70\u9E23\u3002",
    icon: "\u25C9"
  },
  // ───────────── 苍 通用再扩充：效果伤害 4 张 R ─────────────
  {
    id: "blue_rain_blade",
    name: "\u51B7\u96E8\u950B\u5203",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u51CF\u5C11\u5BF9\u65B9 300 \u70B9\u6C14\u573A\u3002",
    flavor: "\u51B7\u96E8\u843D\u5728\u80A9\u5934\uFF0C\u50CF\u5200\u950B\u4E00\u6837\u6E05\u9192\u3002",
    icon: "\u2744"
  },
  {
    id: "blue_frost_recoil",
    name: "\u5BD2\u971C\u53CD\u9707",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u51CF\u5C11\u5BF9\u65B9 400 \u70B9\u6C14\u573A\u5E76\u4F7F\u81EA\u5DF1\u5931\u53BB 100 \u70B9\u6C14\u573A\u3002",
    flavor: "\u9707\u788E\u51B0\u9762\u7684\u529B\u91CF\uFF0C\u4E5F\u4F1A\u9707\u75BC\u81EA\u5DF1\u7684\u624B\u8155\u3002",
    icon: "\u25C7"
  },
  {
    id: "blue_tide_siphon",
    name: "\u6F6E\u606F\u56DE\u6D41",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u51CF\u5C11\u5BF9\u65B9 200 \u70B9\u6C14\u573A\uFF0C\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 200 \u70B9\u6C14\u573A\u3002",
    flavor: "\u9000\u6F6E\u7684\u6D77\u6C34\u4F1A\u628A\u8D1D\u58F3\u9001\u56DE\u5CB8\u8FB9\u3002",
    icon: "\u223D"
  },
  {
    id: "blue_ripple_draw",
    name: "\u6D9F\u6F2A\u4F59\u6CE2",
    color: "blue",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u51CF\u5C11\u5BF9\u65B9 200 \u70B9\u6C14\u573A\u5E76\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u6C34\u9762\u7684\u6D9F\u6F2A\u6563\u5F00\u65F6\uFF0C\u65B0\u7684\u7075\u611F\u4E5F\u8DDF\u7740\u6D6E\u4E86\u4E0A\u6765\u3002",
    icon: "\u224B"
  },
  // ───────────── 苍 月城 澪 专属（8 张） ─────────────
  {
    id: "mio_lake_fairy",
    name: "\u6E56\u4E2D\u4ED9\u5973-\u6708\u57CE\u6FAA",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "character",
    rarity: "UR",
    key: true,
    relay: 1,
    activate: true,
    atk: 2e3,
    def: 100,
    text: "\u4EA4\u63A5 1\u3002\u767B\u573A\uFF0C\u53D1\u52A8\uFF1A\u53D1\u73B0 1 \u5F20\u4EFB\u610F\u84DD\u8272\u6CD5\u672F\u5361\u3002",
    flavor: "\u201C\u6E56\u5FC3\u7684\u6708\u4EAE\uFF0C\u662F\u7559\u7ED9\u8FF7\u8DEF\u4E4B\u4EBA\u7684\u4E00\u5C01\u4FE1\u3002\u201D",
    icon: "\u263E"
  },
  {
    id: "mio_desire",
    name: "\u6E34\u6C42",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u652F\u4ED8 500 \u70B9\u6C14\u573A\uFF0C\u4ECE\u5361\u7EC4\u9009 1 \u5F20\u300C\u6E34\u6C42\u300D\u4EE5\u5916\u7684\u5373\u5174\u6CD5\u672F\u5361\uFF0C\u5C06\u5B83\u7684 2 \u5F20\u590D\u5236\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u8D8A\u662F\u5F97\u4E0D\u5230\u7684\uFF0C\u8D8A\u4F1A\u5728\u5FC3\u91CC\u7FFB\u6D8C\u6210\u6F6E\u3002",
    icon: "\u2726"
  },
  {
    id: "mio_sunset_longing",
    name: "\u61A7\u61AC\u5915\u9633",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "instant",
    rarity: "SR",
    text: "\u652F\u4ED8 500 \u70B9\u6C14\u573A\uFF0C\u6263\u9664\u5BF9\u65B9 600 \u70B9\u6C14\u573A\u3002\u5782\u5371\uFF1A\u989D\u5916\u6263\u9664\u5BF9\u65B9 600 \u70B9\u6C14\u573A\u3002",
    flavor: "\u5915\u9633\u6C89\u8FDB\u6D77\u91CC\u7684\u90A3\u4E00\u77AC\uFF0C\u5979\u597D\u50CF\u770B\u89C1\u4E86\u66F4\u8FDC\u7684\u5730\u65B9\u3002",
    icon: "\u2600"
  },
  {
    id: "mio_moon_shadow",
    name: "\u5BF9\u5F71\u9080\u6708-\u6708\u57CE\u6FAA",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "character",
    rarity: "SR",
    activate: true,
    atk: 1200,
    def: 100,
    text: "\u767B\u573A\uFF0C\u53D1\u52A8\uFF1A\u9009\u62E9\u652F\u4ED8 100 / 200 / 300 / 400 / 500 / 600 \u70B9\u6C14\u573A\u4E2D\u7684 1 \u4E2A\u6863\u4F4D\uFF0C\u8FD9\u5F20\u5361\u7684\u821E\u53F0\u80FD\u529B\u4E0E\u821E\u53F0\u7ECF\u9A8C\u4E0A\u5347\u90A3\u4E2A\u6570\u503C\u3002\u5782\u5371\uFF1A\u8FD9\u5F20\u5361\u83B7\u5F97\u8FF7\u4EBA\u3002",
    flavor: "\u201C\u5BF9\u5F71\u6210\u4E09\u4EBA\u2014\u2014\u4ECA\u665A\uFF0C\u8FDE\u6708\u4EAE\u4E5F\u6765\u8D74\u6211\u7684\u7EA6\u3002\u201D",
    icon: "\u263E"
  },
  {
    id: "mio_deep_sea_palace",
    name: "\u6DF1\u6D77\u9C7C\u5BAB-\u6708\u57CE\u6FAA",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "character",
    rarity: "SR",
    activate: true,
    atk: 1e3,
    def: 300,
    text: "\u53D1\u52A8\uFF1A\u672C\u56DE\u5408\u4F60\u4E0B\u6B21\u4F7F\u7528\u5373\u5174\u6CD5\u672F\u65F6\uFF0C\u652F\u4ED8 500 \u70B9\u6C14\u573A\uFF0C\u5C06\u5176 1 \u5F20\u590D\u5236\u7F6E\u5165\u4F60\u7684\u624B\u724C\u3002",
    flavor: "\u6C89\u5165\u6700\u6DF1\u7684\u6D77\u5E95\uFF0C\u90A3\u91CC\u6709\u4E00\u5EA7\u53EA\u542C\u89C1\u5FC3\u8DF3\u7684\u5BAB\u6BBF\u3002",
    icon: "\u2756"
  },
  {
    id: "mio_stage_tide",
    name: "\u821E\u53F0\u6F6E\u6C50",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u4E3A\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u8282\u76EE\u6CD5\u672F\u6DFB\u52A0 1 \u70B9\u6F6E\u6C50\u6307\u793A\u7269\u3002\uFF08\u6F6E\u6C50\u6307\u793A\u7269\uFF1A\u6BCF\u70B9\u5728\u6301\u6709\u8005\u56DE\u5408\u5F00\u59CB\u65F6\u4E3A\u5176\u6062\u590D 100 \u70B9\u6C14\u573A\u3002\uFF09",
    flavor: "\u6F6E\u6C34\u6F2B\u4E0A\u821E\u53F0\uFF0C\u706F\u5149\u50CF\u6D6A\u5C16\u7684\u788E\u94F6\u3002",
    icon: "\u224B"
  },
  {
    id: "mio_moon_wave",
    name: "\u6708\u6D6A-\u6708\u57CE\u6FAA",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "character",
    rarity: "R",
    atk: 400,
    def: 400,
    text: "1. \u767B\u573A\uFF1A\u652F\u4ED8\u7B49\u540C\u4E8E\u5DF1\u65B9\u573A\u4E0A\u8282\u76EE\u6CD5\u672F\u6570\u91CF \xD7 100 \u70B9\u7684\u6C14\u573A\uFF0C\u4E3A\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u8282\u76EE\u6CD5\u672F\u6DFB\u52A0 1 \u4E2A\u6F6E\u6C50\u6307\u793A\u7269\u30022. \u8FD9\u5F20\u5361\u5728\u573A\u4E0A\u65F6\uFF0C\u6F6E\u6C50\u6307\u793A\u7269\u4E3A\u5DF1\u65B9\u5076\u50CF\u6062\u590D\u6C14\u573A\u65F6\uFF0C\u8FD9\u5F20\u5361\u83B7\u5F97\u6062\u590D\u503C\u7B49\u91CF\u7684\u821E\u53F0\u80FD\u529B\u548C\u821E\u53F0\u7ECF\u9A8C\u3002",
    flavor: "\u6D6A\u82B1\u7FFB\u4E0A\u7901\u77F3\uFF0C\u628A\u6708\u5149\u788E\u6210\u4E00\u5730\u94F6\u9CDE\u3002",
    icon: "\u25C8"
  },
  {
    id: "mio_true_curtain",
    name: "\u771F\u6B63\u7684\u8C22\u5E55",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u8FD9\u5F20\u5361\u4F7F\u7528\u540E\u4ECE\u6E38\u620F\u4E2D\u9664\u5916\u800C\u4E0D\u662F\u8FDB\u5165\u540E\u53F0\u3002\u5C06\u5DF1\u65B9\u6C14\u573A\u652F\u4ED8\u81F3 100 \u70B9\uFF1B\u6BCF\u56E0\u6B64\u6CD5\u5931\u53BB 200 \u70B9\u6C14\u573A\uFF0C\u5C31\u968F\u673A\u4E3A\u5DF1\u65B9\u573A\u4E0A 1 \u4E2A\u8282\u76EE\u6CD5\u672F\u6DFB\u52A0 1 \u4E2A\u6F6E\u6C50\u6307\u793A\u7269\uFF1B\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u89D2\u8272\u83B7\u5F97\u7B49\u540C\u4E8E\u652F\u4ED8\u6C14\u573A\u7684\u821E\u53F0\u80FD\u529B\u3002",
    flavor: "\u706F\u6697\u4E0B\u53BB\u4E4B\u524D\uFF0C\u5979\u8981\u628A\u6700\u540E\u4E00\u58F0\u8C22\u5E55\uFF0C\u7559\u7ED9\u771F\u6B63\u91CD\u8981\u7684\u4EBA\u3002",
    icon: "\u2727"
  },
  {
    id: "mio_trial_song",
    name: "\u8BD5\u5531-\u6708\u57CE\u6FAA",
    color: "blue",
    scope: "character",
    heroId: "hero_mio",
    type: "character",
    rarity: "UR",
    key: true,
    atk: 1e3,
    def: 1e3,
    unlockEpisodeId: "ep_990_mio_01",
    text: "\u767B\u573A\u3001\u8C22\u5E55\uFF1A\u968F\u673A\u5C06 1 \u5F20\u82CD\u8272\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF08\u7531\u5361\u6C60\u968F\u673A\u751F\u6210\uFF0C\u4E0D\u6D88\u8017\u724C\u5E93\uFF09\u3002",
    flavor: "\u201C\u51AC\u5929\u7684\u7B2C\u4E00\u675F\u8FFD\u5149\u843D\u4E0B\u6765\u7684\u65F6\u5019\uFF0C\u6211\u597D\u50CF\u542C\u89C1\u4E86\u4EE5\u540E\u7684\u5F88\u591A\u5E74\u3002\u201D",
    icon: "\u263E"
  },
  // ───────────── 堇 通用（3） ─────────────
  {
    id: "purple_standin_shizuku",
    name: "\u66FF\u89D2\xB7\u96EB",
    color: "purple",
    scope: "color",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 1e3,
    text: "\u767B\u573A\uFF1A\u82E5\u4F60\u7684\u540E\u53F0\u6709\u5361\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u4E3B\u89D2\u7F3A\u5E2D\uFF1F\u6CA1\u5173\u7CFB\uFF0C\u53F0\u8BCD\u6211\u5168\u90FD\u80CC\u4E0B\u6765\u4E86\u3002\u201D",
    icon: "\u2756"
  },
  {
    id: "purple_curtain_swap",
    name: "\u5E55\u540E\u6362\u573A",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u5C06 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09\uFF0C\u7136\u540E\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u706F\u6697\u4E09\u79D2\uFF0C\u53F0\u4E0A\u5DF2\u7ECF\u6362\u4E86\u4E00\u4E2A\u4EBA\u3002",
    icon: "\u2726"
  },
  {
    id: "purple_relay_echo",
    name: "\u4EA4\u63A5\u56DE\u54CD",
    color: "purple",
    scope: "color",
    type: "program",
    rarity: "R",
    text: "\u5F53\u4F60\u672C\u56DE\u5408\u7B2C\u4E00\u6B21\u8FDB\u884C\u4EA4\u63A5\u540E\uFF0C\u672C\u56DE\u5408\u989D\u5916\u83B7\u5F97 1 \u6B21\u53EC\u5524\u89D2\u8272\u7684\u673A\u4F1A\u3002",
    flavor: "\u628A\u8BDD\u7B52\u9012\u51FA\u53BB\u7684\u90A3\u4E00\u523B\uFF0C\u6545\u4E8B\u8FD8\u5728\u7EE7\u7EED\u3002",
    icon: "\u266A"
  },
  // ───────────── 堇 通用（原宵月 夜专属并入 4） ─────────────
  {
    id: "yoru_masked_act",
    name: "\u591C\xB7\u5047\u9762\u602A\u6F14",
    color: "purple",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1500,
    def: 1e3,
    text: "\u767B\u573A\uFF1A\u4ECE\u540E\u53F0\u968F\u673A\u5C06 1 \u5F20\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u731C\u731C\u9762\u5177\u4E0B\u9762\u662F\u8C01\uFF1F\u2014\u2014\u731C\u5BF9\u4E86\u4E5F\u6CA1\u5956\u3002\u201D",
    icon: "\u2726"
  },
  {
    id: "yoru_secret_script",
    name: "\u591C\xB7\u79D8\u5BC6\u5267\u672C",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u5931\u53BB 500 \u70B9\u6C14\u573A\uFF0C\u4ECE\u540E\u53F0\u5C06 1 \u5F20\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u8FD9\u4E00\u9875\u5199\u7684\u662F\u4F60\u7684\u53F0\u8BCD\uFF0C\u8981\u770B\u770B\u5417\uFF1F\u201D",
    icon: "\u2727"
  },
  {
    id: "yoru_backstage_fingers",
    name: "\u591C\xB7\u5E55\u540E\u4E4B\u624B",
    color: "purple",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1e3,
    def: 1500,
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u82E5\u4F60\u7684\u540E\u53F0\u6709 3 \u5F20\u4EE5\u4E0A\u5361\uFF0C\u6C14\u573A\u56DE\u590D 500 \u70B9\u3002",
    flavor: "\u770B\u4E0D\u89C1\u7684\u624B\uFF0C\u624D\u6700\u4F1A\u64CD\u7EB5\u821E\u53F0\u3002",
    icon: "\u263D"
  },
  {
    id: "yoru_curtain_call",
    name: "\u591C\xB7\u8C22\u5E55\u9000\u573A",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "SR",
    text: "\u5C06 1 \u4E2A\u654C\u65B9\u5B88\u5907\u8868\u793A\u89D2\u8272\u9001\u5165\u5176\u6301\u6709\u8005\u7684\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09\uFF0C\u7136\u540E\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u706F\u5149\u6697\u4E0B\u2014\u2014\u8FD9\u4F4D\u6F14\u5458\uFF0C\u8BE5\u9000\u573A\u4E86\u3002\u201D",
    icon: "\u263D"
  },
  // ───────────── 堇 通用扩充：后台资源运营（墓地回收 / 堆墓 / 特殊登场 / 厚度，4 张） ─────────────
  {
    id: "purple_backstage_offer",
    name: "\u5E55\u540E\u732E\u796D",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "N",
    text: "\u5C06\u4F60\u7684\u540E\u53F0\u4E2D 1 \u5F20\u5361\u4ECE\u6E38\u620F\u4E2D\u9664\u5916\uFF0C\u7136\u540E\u62BD 1 \u5F20\u724C\u5E76\u56DE\u590D 500 \u70B9\u6C14\u573A\u3002",
    flavor: "\u628A\u5DF2\u7ECF\u843D\u5E55\u7684\u65E7\u9053\u5177\u6536\u8FDB\u4ED3\u5E93\u6DF1\u5904\uFF0C\u6362\u4E00\u8EAB\u8F7B\u76C8\u91CD\u65B0\u767B\u573A\u3002",
    icon: "\u2660"
  },
  {
    id: "purple_stage_burial",
    name: "\u5E55\u540E\u5E03\u7F6E",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "R",
    text: "\u4ECE\u4F60\u7684\u5361\u7EC4\u9009\u62E9 1 \u5F20\u89D2\u8272\u5361\u76F4\u63A5\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u8FDB\u5165\u624B\u724C\uFF09\uFF0C\u7136\u540E\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u6709\u4E9B\u6F14\u5458\u4E0D\u5FC5\u7AD9\u5728\u805A\u5149\u706F\u4E0B\uFF0C\u5148\u5728\u5E55\u540E\u7B49\u7740\u5979\u7684\u65F6\u673A\u3002",
    icon: "\u2663"
  },
  {
    id: "purple_archivist_mei",
    name: "\u6863\u6848\u7BA1\u7406\u5458\xB7\u5BD0",
    color: "purple",
    scope: "color",
    type: "character",
    rarity: "R",
    atk: 1200,
    def: 1600,
    text: "\u767B\u573A\uFF1A\u4F60\u540E\u53F0\u4E2D\u6BCF\u6709 3 \u5F20\u5361\uFF0C\u6B64\u5361\u821E\u53F0\u80FD\u529B\u4E0E\u821E\u53F0\u7ECF\u9A8C\u6C38\u4E45 +300\uFF08\u6700\u591A\u6309 9 \u5F20\u540E\u53F0\u5361\u8BA1\uFF0C\u5373\u6700\u591A +900/+900\uFF09\u3002",
    flavor: "\u6BCF\u4E00\u5377\u88AB\u5C01\u5B58\u7684\u5E55\u540E\u8BB0\u5F55\uFF0C\u90FD\u662F\u5979\u4E0B\u4E00\u6B21\u767B\u53F0\u7684\u5E95\u6C14\u3002",
    icon: "\u25A5"
  },
  {
    id: "purple_revive_encore",
    name: "\u8FD4\u573A\u5B89\u53EF",
    color: "purple",
    scope: "color",
    type: "instant",
    rarity: "SR",
    text: "\u5931\u53BB 500 \u70B9\u6C14\u573A\uFF0C\u9009\u62E9\u4F60\u7684\u540E\u53F0\u4E2D 1 \u5F20\u975E KEY \u89D2\u8272\u5361\uFF0C\u5728\u5DF1\u65B9\u7A7A\u89D2\u8272\u4F4D\u4EE5\u5B88\u5907\u8868\u793A\u7279\u6B8A\u767B\u573A\uFF08\u4E0D\u5360\u7528\u5E38\u89C4\u767B\u573A\u6B21\u6570\uFF1B\u82E5\u5176\u5E26\u6709\u767B\u573A\u6548\u679C\u5219\u6B63\u5E38\u89E6\u53D1\uFF09\u3002",
    flavor: "\u201C\u89C2\u4F17\u558A\u5B89\u53EF\u7684\u58F0\u97F3\u8FD8\u6CA1\u505C\u2014\u2014\u628A\u521A\u624D\u9000\u573A\u7684\u5979\uFF0C\u518D\u8BF7\u56DE\u821E\u53F0\uFF01\u201D",
    icon: "\u2756"
  },
  // ───────────── 堇 通用再扩充：UR KEY 场地「双方可发动的骰子对决」（1 张） ─────────────
  {
    id: "purple_mystery_duel_stage",
    name: "\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0",
    color: "purple",
    scope: "color",
    type: "field",
    rarity: "UR",
    key: true,
    activate: true,
    text: "\u53CC\u65B9\u73A9\u5BB6\u5747\u53EF\u5728\u81EA\u5DF1\u7684\u56DE\u5408\u4F7F\u7528\u8FD9\u5F20\u5361\u7684\u53D1\u52A8\u6548\u679C\uFF08\u6BCF\u56DE\u5408\u9650 1 \u6B21\uFF09\u3002\u53D1\u52A8\uFF1A\u63B7 1 \u6B21\u9AB0\u5B50\u2014\u20141 \u548C 2 \u70B9\uFF1A\u53D1\u52A8\u65B9\u5931\u53BB 1000 \u70B9\u6C14\u573A\uFF1B3 \u548C 4 \u70B9\uFF1A\u53CC\u65B9\u5076\u50CF\u5404\u5931\u53BB 600 \u70B9\u6C14\u573A\uFF1B5 \u548C 6 \u70B9\uFF1A\u53D1\u52A8\u65B9\u7684\u5BF9\u624B\u5931\u53BB 1500 \u70B9\u6C14\u573A\u3002",
    flavor: "\u5927\u5E55\u62C9\u5F00\u65F6\uFF0C\u6CA1\u4EBA\u77E5\u9053\u9AB0\u5B50\u4F1A\u505C\u5728\u54EA\u4E00\u9762\u3002",
    icon: "\u2684"
  },
  // ───────────── 堇 神宫寺 其方 专属（8） ─────────────
  {
    id: "kihou_quiet_night",
    name: "\u4E0D\u6613\u7684\u5B89\u9759\u591C\u665A",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u4ECE\u5361\u7EC4\u5C06 1 \u5F20\u7D2B\u8272\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\u3002\u82E5\u52A0\u5165\u7684\u5361\u540D\u5B57\u4E2D\u5E26\u6709\u300C\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\uFF0C\u5219\u4E3A\u5BF9\u65B9\u5076\u50CF\u65BD\u52A0 2 \u5C42\u96FE\u6C14\u6307\u793A\u7269\u3002\u8FD9\u5F20\u5361\u4F7F\u7528\u540E\u4E0D\u8FDB\u5165\u540E\u53F0\uFF0C\u800C\u662F\u4ECE\u6E38\u620F\u4E2D\u9664\u5916\u3002",
    flavor: "\u201C\u591C\u8D8A\u5B89\u9759\uFF0C\u96FE\u5C31\u8D8A\u6E05\u695A\u2014\u2014\u5B83\u8BB0\u5F97\u6BCF\u4E00\u4E2A\u6CA1\u8BF4\u5B8C\u7684\u540D\u5B57\u3002\u201D",
    icon: "\u263E"
  },
  {
    id: "kihou_fading_curtain",
    name: "\u6DE1\u51FA\u7684\u8C22\u5E55",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "instant",
    rarity: "SR",
    text: "\u5C06\u6240\u6709\u6211\u65B9\u573A\u4E0A\u7684\u89D2\u8272\u5361\u9001\u5165\u540E\u53F0\u3002\u6BCF\u9001\u5165 1 \u4E2A\uFF0C\u4E3A\u654C\u65B9\u5076\u50CF\u6DFB\u52A0 1 \u5C42\u96FE\u6C14\u6307\u793A\u7269\u5E76\u6062\u590D\u81EA\u8EAB 200 \u70B9\u6C14\u573A\u3002",
    flavor: "\u201C\u706F\u4E00\u76CF\u76CF\u6697\u4E0B\u53BB\uFF0C\u8C22\u5E55\u624D\u6162\u6162\u663E\u51FA\u5F62\u72B6\u3002\u201D",
    icon: "\u2726"
  },
  {
    id: "kihou_light_fog",
    name: "\u5149\u96FE",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "instant",
    rarity: "R",
    text: "\u5C06\u6211\u65B9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u9001\u5165\u540E\u53F0\u624D\u80FD\u53D1\u52A8\u3002\u9009 1 \u4E2A\u654C\u65B9\u573A\u4E0A\u7684\u89D2\u8272\u9001\u5165\u540E\u53F0\u3002",
    flavor: "\u201C\u770B\u6E05\u4E86\u5417\uFF1F\u90A3\u5C42\u53D1\u7740\u5149\u7684\u96FE\uFF0C\u672C\u8EAB\u5C31\u662F\u821E\u53F0\u3002\u201D",
    icon: "\u2756"
  },
  {
    id: "kihou_like_smoke",
    name: "\u5982\u70DF\u5982\u70AB",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "instant",
    rarity: "R",
    text: "\u4E3A\u654C\u65B9\u5076\u50CF\u589E\u52A0 1000 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\uFF0C\u5E76\u4E3A\u5176\u6DFB\u52A0 1 \u5C42\u96FE\u6C14\u6307\u793A\u7269\u3002",
    flavor: "\u201C\u50CF\u70DF\uFF0C\u50CF\u7729\u76EE\u7684\u706F\u2014\u2014\u8D8A\u9760\u8FD1\uFF0C\u8D8A\u770B\u4E0D\u6E05\u3002\u201D",
    icon: "\u2601"
  },
  {
    id: "kihou_i_gaze",
    name: "\u6211\u671B\u6211-\u795E\u5BAB\u5BFA\u5176\u65B9",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "character",
    rarity: "UR",
    key: true,
    relay: 2,
    atk: 2800,
    def: 2500,
    text: "\u4EA4\u63A5 2\u3002\u8C22\u5E55\uFF1A\u4E3A\u654C\u65B9\u5076\u50CF\u6DFB\u52A0 1 \u5C42\u96FE\u6C14\u6307\u793A\u7269\uFF0C\u7136\u540E\u5176\u6BCF\u6709 1 \u5C42\u96FE\u6C14\u6307\u793A\u7269\uFF0C\u5C31\u4E3A\u6211\u65B9\u589E\u52A0 500 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u6211\u671B\u7740\u6211\uFF0C\u50CF\u9694\u7740\u4E00\u6574\u7247\u96FE\u671B\u7740\u4E00\u76CF\u4E0D\u80AF\u7184\u7684\u706F\u3002\u201D",
    icon: "\u2727"
  },
  {
    id: "kihou_fog_moon",
    name: "\u96FE\u6708-\u795E\u5BAB\u5BFA\u5176\u65B9",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "character",
    rarity: "R",
    atk: 1200,
    def: 1400,
    text: "\u767B\u573A\uFF1A\u4ECE\u5361\u7EC4\u548C\u540E\u53F0\u4E2D\u5C06 1 \u5F20\u8BB0\u8FF0\u6709\u300C\u96FE\u6C14\u6307\u793A\u7269\u300D\u7684\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u6708\u4EAE\u6CE1\u5728\u96FE\u91CC\uFF0C\u8FDE\u5F71\u5B50\u90FD\u53D8\u5F97\u6E29\u67D4\u3002\u201D",
    icon: "\u263D"
  },
  {
    id: "kihou_sakura_path",
    name: "\u6A31\u9014\u4E4B\u4E0A-\u795E\u5BAB\u5BFA\u5176\u65B9",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "character",
    rarity: "SR",
    relay: 1,
    atk: 1800,
    def: 2e3,
    text: "\u4EA4\u63A5 1\u3002\u767B\u573A\u3001\u8C22\u5E55\uFF1A\u4E3A\u654C\u65B9\u5076\u50CF\u6DFB\u52A0 1 \u5C42\u96FE\u6C14\u6307\u793A\u7269\u3002",
    flavor: "\u201C\u82B1\u74E3\u843D\u5C3D\u4E4B\u524D\uFF0C\u6211\u4F1A\u6CBF\u7740\u8FD9\u6761\u8DEF\u628A\u96FE\u8D70\u6210\u6625\u5929\u3002\u201D",
    icon: "\u2740"
  },
  {
    id: "kihou_person_in_rain",
    name: "\u96E8\u4E2D\u4EBA-\u795E\u5BAB\u5BFA\u5176\u65B9",
    color: "purple",
    scope: "character",
    heroId: "hero_kihou",
    type: "character",
    rarity: "UR",
    key: true,
    atk: 0,
    def: 0,
    text: "\u8FD9\u5F20\u5361\u7684\u821E\u53F0\u80FD\u529B\u548C\u821E\u53F0\u7ECF\u9A8C\u59CB\u7EC8\u7B49\u4E8E\u53CC\u65B9\u96FE\u6C14\u6307\u793A\u7269\u603B\u548C\u6570\u91CF \xD7 300 \u70B9\u3002",
    flavor: "\u201C\u96E8\u843D\u4E0B\u6765\u7684\u65F6\u5019\uFF0C\u96FE\u7EC8\u4E8E\u6709\u4E86\u91CD\u91CF\u3002\u201D",
    icon: "\u2602"
  },
  // ───────────── 橙 天隙 凛音 专属（8） ─────────────
  {
    id: "rinne_storm_thunder",
    name: "\u66B4\u96E8\u72C2\u96F7-\u5929\u9699\u51DB\u97F3",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "character",
    rarity: "UR",
    key: true,
    relay: 1,
    atk: 1600,
    def: 2e3,
    keywords: ["charm", "spotlight"],
    text: "\u4EA4\u63A5 1\u3002\u8FF7\u4EBA\u3001\u805A\u5149\u3002\u767B\u573A\uFF1A\u573A\u4E0A\u6240\u6709\u4E0D\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\u8FDB\u5165\u4F11\u6B62\u72B6\u6001\u3002",
    flavor: "\u201C\u96F7\u58F0\u843D\u4E0B\u4E4B\u524D\uFF0C\u6574\u7247\u821E\u53F0\u90FD\u4F1A\u5148\u5B89\u9759\u4E0B\u6765\u3002\u201D",
    icon: "\u26A1"
  },
  {
    id: "rinne_electro_beat",
    name: "\u7535\u5B50\u8282\u62CD",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "instant",
    rarity: "SR",
    text: "\u62BD\u7B49\u540C\u4E8E\u81EA\u5DF1\u573A\u4E0A\u4F11\u6B62\u89D2\u8272\u6570\u91CF\u7684\u5361\u3002",
    flavor: "\u201C\u6EF4\u3001\u7B54\u3001\u6EF4\u3001\u7B54\u2014\u2014\u628A\u5FC3\u8DF3\u63A5\u8FDB\u8282\u62CD\u5668\u91CC\u3002\u201D",
    icon: "\u266A"
  },
  {
    id: "rinne_homecoming",
    name: "\u5F52\u5BB6-\u5929\u9699\u51DB\u97F3",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "character",
    rarity: "SR",
    activate: true,
    atk: 500,
    def: 1400,
    text: "1. \u8FD9\u5F20\u5361\u4E00\u76F4\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u30022. \u53D1\u52A8\uFF1A\u521B\u5EFA 1 \u4E2A\u62E5\u6709\u5FEB\u95EA\u548C\u805A\u5149\u7684\u66FF\u8EAB\uFF0C\u5176\u821E\u53F0\u80FD\u529B\u548C\u821E\u53F0\u7ECF\u9A8C\u4E0E\u81EA\u8EAB\u6570\u503C\u76F8\u540C\u3002",
    flavor: "\u201C\u95E8\u6CA1\u9501\u3002\u706F\u8FD8\u4EAE\u7740\u2014\u2014\u53EA\u662F\u4ECA\u5929\uFF0C\u6211\u60F3\u5728\u95E8\u53E3\u591A\u7AD9\u4E00\u4F1A\u513F\u3002\u201D",
    icon: "\u2302"
  },
  {
    id: "rinne_no_homework",
    name: "\u8BFE\u65E0\u5FE7",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "instant",
    rarity: "R",
    text: "\u4F7F 1 \u4E2A\u89D2\u8272\u8FDB\u5165\u4F11\u6B62\u72B6\u6001\u5E76\u4F7F\u5176\u83B7\u5F97 +200/+300\uFF1B\u82E5\u8BE5\u89D2\u8272\u539F\u672C\u5C31\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\uFF0C\u5219\u6539\u4E3A\u4F7F\u5176\u83B7\u5F97 +400/+600\u3002",
    flavor: "\u201C\u4ECA\u5929\u7684\u4F5C\u4E1A\uFF0C\u662F\u597D\u597D\u4F11\u606F\u3002\u201D",
    icon: "\u270E"
  },
  {
    id: "rinne_thunder_echo",
    name: "\u96F7\u9E23\u4F59\u97F5",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "program",
    rarity: "UR",
    key: true,
    activate: true,
    text: "\u53D1\u52A8\uFF1A\u4ECE\u5361\u7EC4\u9009 1 \u5F20\u9EC4\u8272\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF0C\u5E76\u4ECE\u300C\u4F7F\u5176\u83B7\u5F97\u821E\u53F0\u80FD\u529B + \u573A\u4E0A\u4F11\u6B62\u89D2\u8272\u6570\u91CF \xD7 200\u300D\u4E0E\u300C\u4F7F\u5176\u83B7\u5F97\u821E\u53F0\u7ECF\u9A8C + \u573A\u4E0A\u4F11\u6B62\u89D2\u8272\u6570\u91CF \xD7 200\u300D\u4E2D\u9009\u62E9 1 \u9879\u3002",
    flavor: "\u201C\u96F7\u58F0\u65E9\u5C31\u505C\u4E86\uFF0C\u53EF\u8033\u8FB9\u7684\u56DE\u54CD\u8FD8\u5728\u66FF\u5979\u6570\u62CD\u5B50\u3002\u201D",
    icon: "\u266B"
  },
  {
    id: "rinne_dream_stage",
    name: "\u68A6\u4E2D\u821E\u53F0",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "field",
    rarity: "UR",
    key: true,
    text: "\u6BCF\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u4F7F\u56DE\u5408\u5BF9\u5E94\u5076\u50CF\u573A\u4E0A\u6240\u6709\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\u83B7\u5F97 +200/+200\u3002",
    flavor: "\u201C\u7761\u7740\u7684\u4EBA\u4E5F\u5728\u6F14\u51FA\u2014\u2014\u5728\u53EA\u6709\u96F7\u58F0\u77E5\u9053\u7684\u821E\u53F0\u4E0A\u3002\u201D",
    icon: "\u263D"
  },
  {
    id: "rinne_swift_thunder",
    name: "\u8FC5\u96F7\u75BE\u884C-\u5929\u9699\u51DB\u97F3",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "character",
    rarity: "SR",
    atk: 1200,
    def: 1500,
    text: "\u767B\u573A\uFF0C\u8C22\u5E55\uFF1A\u62BD 1 \u5F20\u724C\u3002\u82E5\u62BD\u5230\u7684\u662F\u89D2\u8272\u5361\uFF0C\u4F7F\u5176\u4E0B\u6B21\u767B\u573A\u540E\u83B7\u5F97\u5FEB\u95EA\u548C\u901F\u6F14\uFF1B\u82E5\u5176\u539F\u672C\u5C31\u6709\u5BF9\u5E94\u5173\u952E\u8BCD\uFF0C\u5219\u6BCF\u4E2A\u5BF9\u5E94\u5173\u952E\u8BCD\u6539\u4E3A\u4E3A\u6211\u65B9\u5076\u50CF\u6DFB\u52A0 200 \u70B9\u6C14\u573A\uFF08\u53EF\u8D85\u51FA\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u8FFD\u4E0D\u4E0A\u6211\u7684\uFF0C\u4E0D\u53EA\u6709\u96F7\u58F0\u3002\u201D",
    icon: "\u21AF"
  },
  {
    id: "rinne_flash_thunder",
    name: "\u4E00\u95EA\u96F7\u9E23-\u5929\u9699\u51DB\u97F3",
    color: "yellow",
    scope: "character",
    heroId: "hero_rinne",
    type: "character",
    rarity: "R",
    activate: true,
    atk: 0,
    def: 1e3,
    text: "\u53D1\u52A8\uFF1A\u51CF\u5C11\u654C\u65B9\u5076\u50CF 200 \xD7 \u5DF1\u65B9\u573A\u4E0A\u4F11\u6B62\u89D2\u8272\u6570\u91CF\u7684\u6C14\u573A\u3002",
    flavor: "\u201C\u53EA\u8981\u4E00\u77AC\uFF0C\u5C31\u591F\u7167\u4EAE\u6574\u7247\u591C\u7A7A\u3002\u201D",
    icon: "\u2739"
  },
  // ───────────── 中立 新一批（9） ─────────────
  {
    id: "neutral_wake_up",
    name: "\u4E0D\u60F3\u8D77\u5E8A",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u4F11\u6B62\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u4E0D\u5728\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\uFF0C\u4ECE\u5361\u7EC4\u968F\u673A\u5C06 1 \u5F20\u4E0E\u5176\u76F8\u540C\u989C\u8272\u7684\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF1B\u88AB\u4F11\u6B62\u7684\u89D2\u8272\u4E0E\u52A0\u5165\u624B\u724C\u7684\u89D2\u8272\u5747\u83B7\u5F97 +200/+200\u3002",
    flavor: "\u201C\u518D\u7761\u4E94\u5206\u949F\u2026\u2026\u5C31\u4E94\u5206\u949F\u3002\u201D",
    icon: "\u2601"
  },
  {
    id: "neutral_clear_tea",
    name: "\u8BF7\u7528\u6E05\u8336",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u8D4B\u4E88 1 \u4E2A\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\u901F\u6F14\uFF0C\u5E76\u4F7F\u5176\u83B7\u5F97 +300 \u821E\u53F0\u80FD\u529B\u3002",
    flavor: "\u201C\u6162\u6162\u6765\uFF0C\u8336\u8FD8\u6E29\u7740\u3002\u201D",
    icon: "\u2668"
  },
  {
    id: "neutral_agency_leisure",
    name: "\u4E8B\u52A1\u6240\u95F2\u60C5",
    color: "white",
    scope: "neutral",
    unitTag: "unsettled weather",
    type: "instant",
    rarity: "SR",
    text: "\u4ECE\u5361\u7EC4\u968F\u673A\u5C06 1 \u5F20\u540D\u5B57\u4E2D\u5E26\u6709\u300C\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\u300C\u5929\u9699\u51DB\u97F3\u300D\u6216\u300C\u548C\u6CC9\u6E1A\u300D\u7684\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF0C\u5E76\u4F7F\u5176\u83B7\u5F97 +500 \u821E\u53F0\u7ECF\u9A8C\u3002",
    flavor: "\u201C\u6CA1\u6709\u884C\u7A0B\u7684\u4E0B\u5348\uFF0C\u8FDE\u65F6\u949F\u90FD\u8D70\u5F97\u6162\u4E00\u70B9\u3002\u201D",
    icon: "\u273F"
  },
  {
    id: "neutral_study_practice",
    name: "\u5B66\u8BC6\u4FEE\u884C",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u4ECE\u4EE5\u4E0B 2 \u4E2A\u6548\u679C\u4E2D\u9009\u62E9 1 \u4E2A\uFF1A\xB7 \u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u89D2\u8272\uFF0C\u76F4\u5230\u56DE\u5408\u7ED3\u675F\u5176\u821E\u53F0\u80FD\u529B +1000\uFF1B\xB7 \u4ECE\u5361\u7EC4\u968F\u673A\u5C06 1 \u5F20\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF0C\u5E76\u4F7F\u5176\u83B7\u5F97 +400/+200\u3002",
    flavor: "\u201C\u821E\u53F0\u4E4B\u5916\uFF0C\u4E5F\u8981\u628A\u6BCF\u4E00\u9875\u4E66\u7FFB\u5230\u4F1A\u53D1\u5149\u4E3A\u6B62\u3002\u201D",
    icon: "\u270D"
  },
  {
    id: "neutral_mist_arc",
    name: "\u96FE\u95F4\u7535\u5F27",
    color: "white",
    scope: "neutral",
    unitTag: "unsettled weather",
    type: "program",
    rarity: "UR",
    key: true,
    activate: true,
    text: "\u53D1\u52A8\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\u5C06\u5176\u9001\u5165\u540E\u53F0\uFF0C\u7136\u540E\u4ECE\u4EE5\u4E0B 2 \u4E2A\u6548\u679C\u4E2D\u9009\u62E9 1 \u4E2A\u751F\u6548\uFF1A\xB7 \u521B\u5EFA 1 \u4E2A\u5177\u6709\u5176\u5C5E\u6027\u503C\u3001\u5E26\u6709\u5FEB\u95EA\u548C\u805A\u5149\u7684\u300C\u66FF\u8865\u300D\uFF0C\u5E76\u4ECE\u5361\u7EC4\u968F\u673A\u5C06 1 \u5F20\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF1B\xB7 \u4ECE\u5361\u7EC4\u968F\u673A\u5C06 1 \u5F20\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C\uFF0C\u5E76\u4E3A\u5BF9\u65B9\u5076\u50CF\u6DFB\u52A0 1 \u70B9\u96FE\u6C14\u6307\u793A\u7269\u3002",
    flavor: "\u201C\u96FE\u91CC\u4EAE\u8D77\u4E00\u77AC\u7684\u7535\u5149\uFF0C\u50CF\u662F\u8C01\u6CA1\u8BF4\u5B8C\u7684\u5FC3\u4E8B\u3002\u201D",
    icon: "\u26A1"
  },
  {
    id: "neutral_breakfast_service",
    name: "\u65E9\u9910\u670D\u52A1",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "R",
    text: "\u4E3A\u53CC\u65B9\u5076\u50CF\u589E\u52A0 1000 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u51FA\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u5148\u5403\u65E9\u996D\uFF0C\u518D\u8C08\u68A6\u60F3\u3002\u201D",
    icon: "\u2668"
  },
  {
    id: "neutral_dessert_time",
    name: "\u751C\u70B9\u65F6\u5149",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "R",
    text: "\u6BCF\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u4E3A\u53CC\u65B9\u5076\u50CF\u589E\u52A0 300 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u51FA\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u6F14\u51FA\u7ED3\u675F\u540E\uFF0C\u751C\u70B9\u662F\u53E6\u4E00\u573A\u5B89\u53EF\u3002\u201D",
    icon: "\u2740"
  },
  {
    id: "neutral_after_school",
    name: "\u653E\u8BFE\u540E",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u53CC\u65B9\u5076\u50CF\u6C14\u573A\u6BCF\u76F8\u5DEE 1000\uFF0C\u5C31\u62BD 1 \u5F20\u5361\uFF08\u6700\u591A\u62BD 3 \u5F20\uFF09\u3002",
    flavor: "\u201C\u94C3\u58F0\u4E00\u54CD\uFF0C\u5929\u53F0\u7684\u98CE\u5C31\u628A\u8BFE\u672C\u5439\u5230\u4E86\u6700\u540E\u4E00\u9875\u3002\u201D",
    icon: "\u266A"
  },
  {
    id: "neutral_hazy_heartbeat",
    name: "\u6726\u80E7\u7684\u5FC3\u8DF3",
    color: "white",
    scope: "neutral",
    unitTag: "unsettled weather",
    type: "program",
    rarity: "UR",
    key: true,
    activate: true,
    dormant: 1,
    text: "\u4F11\u7720 1\u3002\u53D1\u52A8\uFF1A\u51CF\u5C11\u654C\u65B9\u5076\u50CF\u7B49\u540C\u4E8E 200 \xD7 \u573A\u4E0A\u6240\u6709\u4F11\u6B62\u89D2\u8272\u6570\u91CF + 100 \xD7 \u573A\u4E0A\u96FE\u6C14\u6307\u793A\u7269\u603B\u548C \u7684\u6C14\u573A\u3002",
    flavor: "\u201C\u9694\u7740\u96FE\uFF0C\u8FDE\u5FC3\u8DF3\u90FD\u542C\u4E0D\u771F\u5207\u2014\u2014\u53EF\u5B83\u786E\u5B9E\u5728\u54CD\u3002\u201D",
    icon: "\u2601"
  },
  // ───────────── 中立 新一批（9）· unsettled weather / 喝彩指示物 / 骰子 ─────────────
  {
    id: "neutral_birds_fish",
    name: "\u98DE\u9E1F\u4E0E\u6E38\u9C7C",
    color: "white",
    scope: "neutral",
    type: "program",
    rarity: "R",
    activate: true,
    text: "\u53D1\u52A8\uFF1A\u9009\u62E9 2 \u6B21\uFF1A\u51CF\u5C11\u5BF9\u65B9 300 \u70B9\u6C14\u573A\uFF0C\u6216\u589E\u52A0\u6211\u65B9 300 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u7A81\u7834\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u98DE\u9E1F\u63A0\u8FC7\u6C34\u9762\uFF0C\u6E38\u9C7C\u8DC3\u51FA\u5012\u5F71\u2014\u2014\u5B83\u4EEC\u90FD\u5728\u540C\u4E00\u7247\u5929\u7A7A\u91CC\u3002\u201D",
    icon: "\u27E1"
  },
  {
    id: "neutral_shopping_street",
    name: "\u5546\u5E97\u8857\u91C7\u8D2D",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u4ECE\u4EE5\u4E0B 3 \u4E2A\u9009\u9879\u4E2D\u9009\u62E9 2 \u4E2A\uFF1A1. \u589E\u52A0\u6211\u65B9 500 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\uFF1B2. \u62BD 1 \u5F20\u5361\uFF1B3. \u5728\u5DF1\u65B9\u573A\u4E0A\u4EE5\u5B88\u5907\u8868\u793A\u521B\u5EFA 1 \u4E2A 500/500 \u7684\u300C\u66FF\u8EAB\u300DToken\u3002",
    flavor: "\u201C\u5DE6\u624B\u63D0\u7740\u521A\u51FA\u7089\u7684\u70B9\u5FC3\uFF0C\u53F3\u624B\u62CE\u7740\u4ECA\u665A\u7684\u52A0\u9910\u2014\u2014\u9884\u7B97\uFF1F\u5F53\u7136\u662F\u5728\u8D85\u652F\u4E4B\u524D\u82B1\u5B8C\uFF01\u201D",
    icon: "\u25C8"
  },
  {
    id: "neutral_camp_breakfast",
    name: "\u5408\u5BBF\u65E5\u7684\u65E9\u9910",
    color: "white",
    scope: "neutral",
    unitTag: "unsettled weather",
    type: "instant",
    rarity: "SR",
    text: "\u4ECE\u5361\u7EC4\u548C\u540E\u53F0\u5404\u9009 1 \u5F20\u89D2\u8272\u5361\u4E0E 1 \u5F20\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u5473\u564C\u6C64\u7684\u96FE\u6C14\u91CC\uFF0C\u80FD\u770B\u89C1\u4ECA\u5929\u4E00\u6574\u5929\u7684\u5FC3\u60C5\u3002\u201D",
    icon: "\u2668"
  },
  {
    id: "neutral_care",
    name: "\u5475\u62A4",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u4E0D\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\uFF0C\u4F7F\u5176\u8FDB\u5165\u4F11\u6B62\u72B6\u6001\uFF1B\u7136\u540E\u4ECE\u5361\u7EC4\u5C06 1 \u5F20\u4E0E\u5176\u76F8\u540C\u989C\u8272\u7684\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u7D2F\u4E86\u7684\u8BDD\uFF0C\u5C31\u5148\u5728\u8FD9\u91CC\u6B47\u4E00\u4F1A\u513F\u5427\u3002\u201D",
    icon: "\u2740"
  },
  {
    id: "neutral_mood_barometer",
    name: "\u5FC3\u60C5\u6674\u96E8\u8868",
    color: "white",
    scope: "neutral",
    type: "program",
    rarity: "UR",
    key: true,
    activate: true,
    text: "\u53D1\u52A8\uFF1A\u629B\u63B7 1 \u679A 6 \u9762\u9AB0\u5B50\uFF0C\u6839\u636E\u70B9\u6570\u89E6\u53D1\u6548\u679C\uFF1A1. \u51CF\u5C11\u6211\u65B9 500 \u70B9\u6C14\u573A\uFF1B2. \u5BF9\u624B\u62BD 1 \u5F20\u724C\uFF1B3. \u968F\u673A\u9000\u573A 1 \u4E2A\u6211\u65B9\u89D2\u8272\uFF1B4. \u968F\u673A\u9000\u573A 1 \u4E2A\u654C\u65B9\u89D2\u8272\uFF1B5. \u81EA\u5DF1\u62BD 1 \u5F20\u724C\uFF1B6. \u589E\u52A0\u6211\u65B9 500 \u70B9\u6C14\u573A\u3002",
    flavor: "\u201C\u6307\u9488\u505C\u5728\u54EA\u91CC\uFF0C\u4ECA\u5929\u7684\u5FC3\u60C5\u5C31\u662F\u4EC0\u4E48\u5929\u6C14\u3002\u201D",
    icon: "\u2600"
  },
  {
    id: "neutral_sea_fog",
    name: "\u6D77\u96FE",
    color: "white",
    scope: "neutral",
    unitTag: "unsettled weather",
    type: "program",
    rarity: "SR",
    activate: true,
    dormant: 2,
    text: "\u4F11\u7720 2\u3002\u53D1\u52A8\uFF1A\u9000\u573A\u81EA\u5DF1\u573A\u4E0A\u7684 1 \u4E2A\u89D2\u8272\uFF0C\u968F\u540E\u9009\u62E9 1 \u9879\uFF1A\u8FD9\u5F20\u5361\u83B7\u5F97\u7B49\u540C\u4E8E\u5176\u767B\u573A\u6240\u9700\u4EA4\u63A5\u6570\u7684\u559D\u5F69\u6307\u793A\u7269\uFF0C\u6216\u4E3A\u5BF9\u65B9\u5076\u50CF\u6DFB\u52A0\u7B49\u540C\u4E8E\u5176\u767B\u573A\u6240\u9700\u4EA4\u63A5\u6570\u7684\u96FE\u6C14\u6307\u793A\u7269\u3002",
    flavor: "\u201C\u6F6E\u58F0\u9000\u53BB\u4EE5\u540E\uFF0C\u96FE\u91CC\u53EA\u5269\u4E0B\u8C01\u4E5F\u6CA1\u8BF4\u51FA\u53E3\u7684\u544A\u522B\u3002\u201D",
    icon: "\u224B"
  },
  {
    id: "neutral_current_ionize",
    name: "\u6D0B\u6D41\u7535\u79BB",
    color: "white",
    scope: "neutral",
    unitTag: "unsettled weather",
    type: "program",
    rarity: "SR",
    activate: true,
    dormant: 2,
    text: "\u4F11\u7720 2\u3002\u53D1\u52A8\uFF1A\u4F11\u6B62\u81EA\u5DF1\u573A\u4E0A\u7684 1 \u4E2A\u89D2\u8272\uFF0C\u7136\u540E\u83B7\u5F97\u7B49\u540C\u4E8E\u81EA\u5DF1\u573A\u4E0A\u4F11\u6B62\u89D2\u8272\u6570\u91CF\u7684\u9009\u62E9\u6B21\u6570\uFF0C\u9009\u62E9\u5BF9\u5E94\u6B21\u6570\u7684\u6548\u679C\u53D1\u52A8\uFF1A1. \u62BD 1 \u5F20\uFF1B2. \u4E3A\u8FD9\u5F20\u5361\u6DFB\u52A0 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF1B3. \u4ECE\u540E\u53F0\u5C06 1 \u5F20\u540D\u5B57\u4E2D\u5E26\u6709\u795E\u5BAB\u5BFA\u5176\u65B9\u3001\u5929\u9699\u51DB\u97F3\u6216\u548C\u6CC9\u6E1A\u7684\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\uFF1B4. \u51CF\u5C11\u5BF9\u65B9 400 \u70B9\u6C14\u573A\u3002",
    flavor: "\u201C\u6D77\u6C34\u5728\u7535\u79BB\u7684\u5FAE\u5149\u91CC\u5206\u6210\u4E24\u534A\uFF0C\u4E00\u534A\u662F\u6F6E\u6D41\uFF0C\u4E00\u534A\u662F\u56DE\u97F3\u3002\u201D",
    icon: "\u2301"
  },
  {
    id: "neutral_dawn_fog_moon_rain",
    name: "\u5929\u660E\u96FE\u6708\u96E8",
    color: "white",
    scope: "neutral",
    unitTag: "unsettled weather",
    type: "program",
    rarity: "UR",
    key: true,
    activate: true,
    dormantX: true,
    text: "\u4F11\u7720 X\u30021. \u8FD9\u5F20\u5361\u5904\u4E8E\u4F11\u7720\u72B6\u6001\u65F6\uFF0C\u53CB\u65B9\u56DE\u5408\u7ED3\u675F\u65F6\u62BD 1 \u5F20\u724C\u30022. \u53D1\u52A8\uFF1A\u8FD9\u4E2A\u56DE\u5408\u81EA\u5DF1\u53EF\u4EE5\u989D\u5916\u8FDB\u884C 2 \u6B21\u89D2\u8272\u767B\u573A\uFF1B\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u8FD9\u5F20\u5361\u6839\u636E\u8FD9\u4E2A\u56DE\u5408\u8FDB\u884C\u7684\u989D\u5916\u767B\u573A\u6B21\u6570\u83B7\u5F97\u7B49\u91CF\u4F11\u7720\u56DE\u5408\u6570\u3002",
    flavor: "\u201C\u5929\u5FEB\u4EAE\u4E86\uFF0C\u96FE\u8FD8\u6CA1\u6563\uFF0C\u6708\u4EAE\u548C\u96E8\u4E00\u8D77\u843D\u5728\u901A\u5F80\u821E\u53F0\u7684\u8DEF\u4E0A\u3002\u201D",
    icon: "\u263E"
  },
  {
    id: "neutral_holiday_rain",
    name: "\u5047\u671F\u4E0E\u96E8",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9\u53CC\u65B9\u573A\u4E0A\u4EFB\u610F 1 \u5F20\u6CD5\u672F\u5361\u5E76\u5C06\u5176\u7834\u574F\u3002",
    flavor: "\u201C\u96BE\u5F97\u7684\u5047\u671F\uFF0C\u504F\u504F\u4E0B\u8D77\u4E86\u96E8\u2014\u2014\u90A3\u5C31\u628A\u6392\u7EC3\u8868\u6298\u6210\u7EB8\u8239\u5427\u3002\u201D",
    icon: "\u2602"
  },
  // ───────────── 中立扩充：星见幕间（12 张：N3 / R3 / SR4 / UR2 KEY，均无组合标记全员可构筑） ─────────────
  {
    id: "neutral_stagehand_iwa",
    name: "\u5B88\u53F0\u573A\u52A1\xB7\u963F\u5CA9",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 500,
    def: 1500,
    keywords: ["spotlight"],
    text: "\u805A\u5149\u3002\u6CA1\u6709\u989D\u5916\u6548\u679C\u3002",
    flavor: "\u201C\u5E55\u5E03\u540E\u9762\u4EA4\u7ED9\u6211\uFF0C\u4F60\u4EEC\u53EA\u7BA1\u5F80\u4EAE\u5904\u7AD9\u3002\u201D",
    icon: "\u25C8"
  },
  {
    id: "neutral_harmony_trainee",
    name: "\u548C\u58F0\u7EC3\u4E60\u751F\xB7\u5343\u6674",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 1e3,
    def: 500,
    keywords: ["haste"],
    text: "\u901F\u6F14\u3002\u6CA1\u6709\u989D\u5916\u6548\u679C\u3002",
    flavor: "\u201C\u7B2C\u4E00\u6B21\u8DDF\u4E0A\u7684\u62CD\u5B50\uFF0C\u4E5F\u8981\u5927\u58F0\u5531\u51FA\u6765\uFF01\u201D",
    icon: "\u266A"
  },
  {
    id: "neutral_hot_coffee",
    name: "\u70ED\u7F50\u5496\u5561",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "N",
    text: "\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 500 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\uFF0C\u5E76\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u4FBF\u5229\u5E97\u70ED\u67DC\u91CC\u6700\u540E\u4E24\u7F50\uFF0C\u4E00\u7F50\u7ED9\u4F60\uFF0C\u4E00\u7F50\u7559\u7ED9\u8FD8\u5728\u8C03\u97F3\u7684\u4EBA\u3002",
    icon: "\u2668"
  },
  {
    id: "neutral_rock_guitar",
    name: "\u5373\u5174\u5409\u4ED6\xB7\u6D9F",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "R",
    atk: 1500,
    def: 1e3,
    keywords: ["pierce"],
    text: "\u7834\u9632\uFF1A\u653B\u51FB\u88AB\u5B88\u5907\u8868\u793A\u7684\u89D2\u8272\u6321\u4E0B\u65F6\uFF0C\u5C06\u8D85\u51FA\u5176\u821E\u53F0\u7ECF\u9A8C\u7684\u5DEE\u503C\u4F5C\u4E3A\u6218\u6597\u4F24\u5BB3\u7ED9\u4E88\u5BF9\u65B9\u5076\u50CF\u3002",
    flavor: "\u201C\u548C\u5F26\u5207\u4E0B\u53BB\uFF0C\u9632\u7EBF\u4E5F\u4F1A\u8DDF\u7740\u98A4\u3002\u201D",
    icon: "\u266B"
  },
  {
    id: "neutral_night_store",
    name: "\u6DF1\u591C\u4FBF\u5229\u5E97",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "R",
    text: "\u4ECE\u4EE5\u4E0B 2 \u9879\u4E2D\u9009\u62E9 1 \u9879\uFF1A\xB7 \u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 1000 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\uFF1B\xB7 \u62BD 2 \u5F20\u724C\uFF0C\u7136\u540E\u9009\u62E9 1 \u5F20\u624B\u724C\u5F03\u7F6E\uFF08\u8FDB\u5165\u540E\u53F0\uFF09\u3002",
    flavor: "\u51CC\u6668\u4E24\u70B9\u7684\u5173\u4E1C\u716E\u8FD8\u5192\u7740\u70ED\u6C14\uFF0C\u4ECA\u591C\u4EFD\u7684\u52C7\u6C14\u4E5F\u4E00\u8D77\u8865\u8D27\u3002",
    icon: "\u25A3"
  },
  {
    id: "neutral_rain_studio",
    name: "\u96E8\u58F0\u5F55\u97F3\u68DA",
    color: "white",
    scope: "neutral",
    type: "program",
    rarity: "R",
    duration: 3,
    text: "\u6301\u7EED 3\u3002\u4F60\u7684\u56DE\u5408\u5F00\u59CB\u65F6\uFF1A\u62BD 1 \u5F20\u724C\uFF0C\u5E76\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 300 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    flavor: "\u96E8\u6EF4\u6572\u7740\u73BB\u7483\u6253\u62CD\u5B50\uFF0C\u5531\u9519\u7684\u90A3\u4E00\u53E5\uFF0C\u5C31\u518D\u6765\u4E00\u904D\u5427\u3002",
    icon: "\u224B"
  },
  {
    id: "neutral_lighting_director",
    name: "\u706F\u5149\u603B\u76D1\xB7\u6F88",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "SR",
    atk: 1300,
    def: 1400,
    keywords: ["spotlight"],
    text: "\u805A\u5149\u3002\u767B\u573A\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A\u53E6 1 \u4E2A\u53CB\u65B9\u89D2\u8272\uFF0C\u672C\u56DE\u5408\u5176\u821E\u53F0\u80FD\u529B +500\uFF0C\u5E76\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\u3002",
    flavor: "\u201C\u522B\u770B\u6211\u2014\u2014\u5149\u6253\u5728\u5979\u8EAB\u4E0A\u7684\u65F6\u5019\uFF0C\u624D\u662F\u6700\u597D\u770B\u7684\u3002\u201D",
    icon: "\u263C"
  },
  {
    id: "neutral_chief_director",
    name: "\u603B\u5BFC\u6F14\xB7\u6634",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "SR",
    relay: 1,
    atk: 1800,
    def: 1700,
    text: "\u4EA4\u63A5 1\u3002\u767B\u573A\uFF1A\u4ECE\u5361\u7EC4\u5C06 1 \u5F20\u8282\u76EE\u6216\u573A\u5730\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u7B2C\u4E09\u5E55\u8D70\u4F4D\u518D\u5FEB\u534A\u62CD\u2014\u2014\u706F\u5149\u3001\u97F3\u54CD\uFF0C\u542C\u6211\u5012\u6570\u4E09\u58F0\u3002\u201D",
    icon: "\u2727"
  },
  {
    id: "neutral_song_request",
    name: "\u73B0\u573A\u70B9\u6B4C",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u53D1\u73B0 1 \u5F20\u4E2D\u7ACB\u901A\u7528\u6CD5\u672F\u5361\uFF08\u4E0D\u542B\u89D2\u8272\u5361\u4E0E\u5E26\u7EC4\u5408\u6807\u8BB0\u7684\u5361\uFF1B\u53D1\u73B0\u4E0D\u53D6\u81EA\u5361\u7EC4\uFF09\u3002",
    flavor: "\u201C\u4E0B\u4E00\u9996\u60F3\u542C\u4EC0\u4E48\uFF1F\u2014\u2014\u5927\u58F0\u544A\u8BC9\u6211\u5427\uFF01\u201D",
    icon: "\u266C"
  },
  {
    id: "neutral_tide_rhythm",
    name: "\u661F\u6F6E\u8282\u62CD",
    color: "white",
    scope: "neutral",
    type: "program",
    rarity: "SR",
    activate: true,
    text: "\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF1A\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 200 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002\u53D1\u52A8\uFF1A\u4E3A\u8FD9\u5F20\u5361\u6DFB\u52A0 2 \u4E2A\u6F6E\u6C50\u6307\u793A\u7269\u3002",
    flavor: "\u6F6E\u6C34\u6F2B\u8FC7\u811A\u8E1D\u7684\u65F6\u5019\uFF0C\u5FC3\u8DF3\u5C31\u4F1A\u8DDF\u4E0A\u526F\u6B4C\u7684\u901F\u5EA6\u3002",
    icon: "\u2248"
  },
  {
    id: "neutral_star_legend_ling",
    name: "\u661F\u89C1\u4F20\u8BF4\xB7\u7FCE",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "UR",
    key: true,
    relay: 2,
    atk: 2600,
    def: 2500,
    keywords: ["spotlight", "charm"],
    text: "\u4EA4\u63A5 2\u3002\u805A\u5149\u3001\u8FF7\u4EBA\u3002\u767B\u573A\uFF1A\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 1000 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\uFF0C\u5E76\u51CF\u5C11\u5BF9\u65B9\u5076\u50CF 1000 \u70B9\u6C14\u573A\uFF1B\u5782\u5371\uFF1A\u6539\u4E3A\u56DE\u590D 2000 \u70B9\u6C14\u573A\u5E76\u51CF\u5C11\u5BF9\u65B9\u5076\u50CF 2000 \u70B9\u6C14\u573A\u3002",
    flavor: "\u201C\u53EA\u8981\u8FD8\u6709\u4EBA\u4EF0\u671B\u8FD9\u7247\u661F\u7A7A\uFF0C\u661F\u89C1\u5E02\u7684\u6B4C\u5C31\u6C38\u8FDC\u4E0D\u4F1A\u843D\u5E55\u3002\u201D",
    icon: "\u2756"
  },
  {
    id: "neutral_star_chorus",
    name: "\u661F\u89C1\u5927\u5408\u5531",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u89D2\u8272\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +300\uFF0C\u5E76\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\uFF1B\u82E5\u5DF1\u65B9\u573A\u4E0A\u89D2\u8272\u4E0D\u5C11\u4E8E 3 \u4E2A\uFF0C\u518D\u62BD 2 \u5F20\u724C\u3002\u4F7F\u7528\u540E\u4ECE\u6E38\u620F\u4E2D\u9664\u5916\u3002",
    flavor: "\u540C\u4E00\u675F\u8FFD\u5149\u4E0B\uFF0C\u6240\u6709\u58F0\u97F3\u5728\u8FD9\u4E00\u523B\u53E0\u6210\u4E86\u540C\u4E00\u6761\u661F\u6CB3\u3002",
    icon: "\u2726"
  },
  // ───────────── 中立扩充：星见风物与群像（12 张：场地 5 / 角色 7，无组合标记全员可构筑） ─────────────
  {
    id: "neutral_rooftop_practice",
    name: "\u5929\u53F0\u7EC3\u4E60\u573A",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "R",
    text: "\u6BCF\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u82E5\u5F53\u524D\u56DE\u5408\u73A9\u5BB6\u5728\u672C\u56DE\u5408\u5207\u6362\u8FC7\u89D2\u8272\u7684\u8868\u793A\u5F62\u5F0F\uFF0C\u8BE5\u73A9\u5BB6\u62BD 1 \u5F20\u724C\uFF08\u624B\u724C\u4E0A\u9650\u89C4\u5219\u7167\u5E38\u9002\u7528\uFF09\u3002",
    flavor: "\u9EC4\u660F\u7684\u98CE\u5439\u8FC7\u94C1\u4E1D\u7F51\uFF0C\u628A\u52A8\u4F5C\u7EC3\u5230\u7B2C\u4E00\u767E\u904D\u65F6\uFF0C\u665A\u971E\u6B63\u597D\u843D\u5728\u80A9\u5934\u3002",
    icon: "\u2727"
  },
  {
    id: "neutral_weekend_street",
    name: "\u5468\u672B\u5546\u5E97\u8857",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "R",
    text: "\u6BCF\u4E2A\u56DE\u5408\u5F00\u59CB\u65F6\uFF08\u5E38\u89C4\u62BD\u724C\u540E\uFF09\uFF1A\u82E5\u5F53\u524D\u56DE\u5408\u73A9\u5BB6\u7684\u624B\u724C\u5C11\u4E8E 3 \u5F20\uFF0C\u8BE5\u73A9\u5BB6\u989D\u5916\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u9CB7\u9C7C\u70E7\u7684\u751C\u9999\u6DF7\u7740\u5531\u7247\u5E97\u7684\u9F13\u70B9\uFF0C\u8865\u7ED9\u6C38\u8FDC\u85CF\u5728\u70ED\u70ED\u95F9\u95F9\u7684\u8857\u89D2\u3002",
    icon: "\u25A4"
  },
  {
    id: "neutral_old_port_depot",
    name: "\u65E7\u6E2F\u4ED3\u5E93\u5267\u573A",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "SR",
    text: "\u6BCF\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u53CC\u65B9\u73A9\u5BB6\u5404\u81EA\u7ED3\u7B97\uFF1A\u82E5\u5176\u573A\u4E0A\u81F3\u5C11\u6709 1 \u4E2A\u89D2\u8272\u4E14\u5168\u90E8\u5904\u4E8E\u5B88\u5907\u8868\u793A\uFF0C\u8BE5\u73A9\u5BB6\u56DE\u590D 300 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    flavor: "\u65E7\u8D27\u7BB1\u642D\u6210\u7684\u4E34\u65F6\u89C2\u4F17\u5E2D\uFF0C\u53CD\u800C\u79BB\u821E\u53F0\u6700\u8FD1\uFF0C\u8FDE\u547C\u5438\u58F0\u90FD\u542C\u5F97\u6E05\u3002",
    icon: "\u2302"
  },
  {
    id: "neutral_tv_tower",
    name: "\u661F\u89C1\u7535\u89C6\u5854",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "SR",
    text: "\u6BCF\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u4F7F\u5F53\u524D\u56DE\u5408\u73A9\u5BB6\u573A\u4E0A\u6240\u6709\u653B\u51FB\u8868\u793A\u7684\u89D2\u8272\u821E\u53F0\u80FD\u529B +200\u3002",
    flavor: "\u767B\u4E0A\u5C55\u671B\u53F0\u5C31\u80FD\u671B\u89C1\u6574\u5EA7\u661F\u89C1\u5E02\u2014\u2014\u4E0B\u4E00\u675F\u5149\u4F1A\u843D\u5728\u54EA\u91CC\uFF0C\u5979\u770B\u5F97\u6700\u6E05\u695A\u3002",
    icon: "\u2656"
  },
  {
    id: "neutral_star_grand_theater",
    name: "\u661F\u89C1\u5927\u5267\u573A",
    color: "white",
    scope: "neutral",
    type: "field",
    rarity: "UR",
    key: true,
    text: "\u6BCF\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u4E3A\u53CC\u65B9\u5076\u50CF\u5404\u589E\u52A0 500 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u51FA\u4E0A\u9650\uFF09\uFF1B\u82E5\u5F53\u524D\u56DE\u5408\u73A9\u5BB6\u573A\u4E0A\u89D2\u8272\u4E0D\u5C11\u4E8E 3 \u4E2A\uFF0C\u8BE5\u73A9\u5BB6\u989D\u5916\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u5F53\u4E3B\u821E\u53F0\u7684\u516B\u5343\u76CF\u706F\u540C\u65F6\u4EAE\u8D77\uFF0C\u6574\u5EA7\u57CE\u5E02\u90FD\u6210\u4E86\u5979\u7684\u89C2\u4F17\u5E2D\u3002",
    icon: "\u2742"
  },
  {
    id: "neutral_stagehand_trainee",
    name: "\u573A\u52A1\u5B66\u5F92\xB7\u5C0F\u6817",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 900,
    def: 1100,
    text: "\u8C22\u5E55\uFF1A\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 500 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u642C\u9053\u5177\u7684\u529B\u6C14\u6211\u8FD8\u6709\uFF01\u53EA\u8981\u80FD\u7ED9\u53F0\u4E0A\u51FA\u4E00\u4EFD\u529B\u2026\u2026\u201D",
    icon: "\u265F"
  },
  {
    id: "neutral_keyboard_seiwa",
    name: "\u952E\u76D8\u624B\xB7\u9752\u79BE",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "N",
    atk: 1e3,
    def: 1e3,
    text: "\u767B\u573A\uFF1A\u82E5\u6B64\u65F6\u4F60\u7684\u624B\u724C\u5C11\u4E8E 3 \u5F20\uFF0C\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u524D\u594F\u4EA4\u7ED9\u6211\uFF0C\u5148\u628A\u5927\u5BB6\u7684\u5FC3\u5B9A\u4E0B\u6765\u3002\u201D",
    icon: "\u266B"
  },
  {
    id: "neutral_bassist_kure",
    name: "\u8D1D\u65AF\u624B\xB7\u66AE\u5DDD",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "R",
    atk: 1500,
    def: 1400,
    keywords: ["charm"],
    text: "\u8FF7\u4EBA\u3002\u6CA1\u6709\u989D\u5916\u6548\u679C\u3002",
    flavor: "\u4F4E\u97F3\u7EBF\u8D34\u7740\u5FC3\u8DF3\u5F80\u524D\u8D70\uFF0C\u8D8A\u542C\u8D8A\u820D\u4E0D\u5F97\u79FB\u5F00\u89C6\u7EBF\u3002",
    icon: "\u2669"
  },
  {
    id: "neutral_chorus_mentor",
    name: "\u548C\u58F0\u6307\u5BFC\xB7\u4E66\u7434",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "R",
    atk: 1200,
    def: 1200,
    text: "\u767B\u573A\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A\u53E6 1 \u4E2A\u53CB\u65B9\u89D2\u8272\uFF0C\u4E3A\u5176\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\u3002",
    flavor: "\u201C\u97F3\u51C6\u518D\u597D\u4E00\u70B9\uFF0C\u628A\u90A3\u4E2A\u95EA\u95EA\u53D1\u4EAE\u7684\u81EA\u5DF1\u5531\u51FA\u6765\u3002\u201D",
    icon: "\u270E"
  },
  {
    id: "neutral_composer_kanade",
    name: "\u7F16\u66F2\u5BB6\xB7\u594F\u592A",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "SR",
    activate: true,
    atk: 1400,
    def: 1600,
    text: "\u53D1\u52A8\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\uFF0C\u89E3\u9664\u5176\u4F11\u6B62\u72B6\u6001\uFF0C\u5E76\u4F7F\u5176\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +200\u3002",
    flavor: "\u201C\u95F4\u594F\u7684\u4F11\u6B62\u7B26\u5DF2\u7ECF\u591F\u957F\u4E86\u2014\u2014\u63A5\u4E0B\u6765\uFF0C\u8BE5\u8FDB\u4F60\u7684 solo \u4E86\uFF01\u201D",
    icon: "\u266C"
  },
  {
    id: "neutral_stage_foreman",
    name: "\u573A\u52A1\u4E3B\u4EFB\xB7\u94C1\u4E5F",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "SR",
    relay: 1,
    atk: 1700,
    def: 1800,
    keywords: ["spotlight"],
    text: "\u4EA4\u63A5 1\u3002\u805A\u5149\u3002\u8C22\u5E55\uFF1A\u5728\u5DF1\u65B9\u7A7A\u89D2\u8272\u4F4D\u4EE5\u5B88\u5907\u8868\u793A\u53EC\u5524 1 \u4E2A\u5E26\u805A\u5149\u7684 500/1000\u300C\u66FF\u8865\u300DToken\uFF08\u82E5\u89D2\u8272\u4F4D\u5DF2\u6EE1\u5219\u4E0D\u53EC\u5524\uFF09\u3002",
    flavor: "\u201C\u7AD9\u4F4D\u522B\u4E71\uFF01\u6211\u9A6C\u4E0A\u53EB\u5019\u8865\u9876\u4E0A\u6765\uFF0C\u6CA1\u4EBA\u4F1A\u770B\u89C1\u821E\u53F0\u51FA\u73B0\u7A7A\u7F3A\uFF01\u201D",
    icon: "\u2692"
  },
  {
    id: "neutral_star_conductor",
    name: "\u661F\u89C1\u6307\u6325\xB7\u6714",
    color: "white",
    scope: "neutral",
    type: "character",
    rarity: "UR",
    key: true,
    relay: 2,
    activate: true,
    atk: 2400,
    def: 2600,
    keywords: ["spotlight"],
    text: "\u4EA4\u63A5 2\u3002\u805A\u5149\u3002\u767B\u573A\uFF1A\u4E3A\u6240\u6709\u5176\u4ED6\u53CB\u65B9\u89D2\u8272\u5404\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08\u4E0D\u8D85\u8FC7\u5404\u81EA\u4E0A\u9650\uFF09\u3002\u53D1\u52A8\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u89D2\u8272\uFF0C\u672C\u56DE\u5408\u5176\u821E\u53F0\u80FD\u529B\u4E0E\u821E\u53F0\u7ECF\u9A8C +600\uFF0C\u7136\u540E\u62BD 1 \u5F20\u724C\u3002",
    flavor: "\u201C\u6240\u6709\u4EBA\u7684\u547C\u5438\u90FD\u5728\u540C\u4E00\u62CD\u4E0A\u2014\u2014\u90A3\u4E48\uFF0C\u8BF7\u5F00\u59CB\u5C5E\u4E8E\u661F\u89C1\u5E02\u7684\u4E50\u7AE0\u3002\u201D",
    icon: "\u2756"
  },
  // ───────────── 中立解牌扩充：单体直接退场（参考游戏王硬解 / 弹手，不受聚光与数值限制） ─────────────
  {
    id: "neutral_retire_order",
    name: "\u6E05\u53F0\u6307\u4EE4",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u9009\u62E9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\uFF08\u4E0D\u53D7\u805A\u5149\u9650\u5236\uFF09\uFF0C\u5C06\u5176\u76F4\u63A5\u9001\u5165\u5176\u6301\u6709\u8005\u7684\u540E\u53F0\uFF08\u6B64\u6548\u679C\u4E0D\u89C6\u4E3A\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF1BToken \u76F4\u63A5\u6D88\u5931\uFF09\u3002\u4F7F\u7528\u540E\u4ECE\u6E38\u620F\u4E2D\u9664\u5916\u3002",
    flavor: "\u201C\u6F14\u51FA\u89C4\u7A0B\u7B2C\u4E03\u6761\uFF1A\u5360\u7528\u901A\u9053\u8005\uFF0C\u8BF7\u7ACB\u5373\u79BB\u573A\u3002\u201D",
    icon: "\u25A3"
  },
  {
    id: "neutral_temp_exit",
    name: "\u4E34\u65F6\u64A4\u573A",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "R",
    text: "\u9009\u62E9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\uFF08\u4E0D\u53D7\u805A\u5149\u9650\u5236\uFF09\uFF0C\u5C06\u5176\u5F39\u56DE\u6301\u6709\u8005\u7684\u624B\u724C\uFF08\u82E5\u624B\u724C\u5DF2\u8FBE 9 \u5F20\u4E0A\u9650\u5219\u9001\u5165\u540E\u53F0\uFF1B\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF0CToken \u76F4\u63A5\u6D88\u5931\uFF09\u3002",
    flavor: "\u201C\u5148\u56DE\u5019\u573A\u5BA4\u8C03\u6574\u4E00\u4E0B\u72B6\u6001\uFF0C\u4E0B\u4E00\u66F2\u518D\u4ECE\u5BB9\u767B\u573A\u3002\u201D",
    icon: "\u21A9"
  },
  // ───────────── 中立扩充：清透与定点除去 3 张 SR 即兴 ─────────────
  {
    id: "neutral_grant_clearflow",
    name: "\u6F84\u97F3\u52A0\u6301",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u9009\u62E9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\uFF0C\u4F7F\u5176\u83B7\u5F97\u300C\u6E05\u900F\u300D\uFF08\u6301\u7EED\u81F3\u79BB\u573A\uFF09\u3002",
    flavor: "\u6E05\u6F88\u900F\u4EAE\u7684\u9AD8\u97F3\u843D\u4E0B\u65F6\uFF0C\u518D\u539A\u91CD\u7684\u5E55\u5E03\u4E5F\u6321\u4E0D\u4F4F\u4E86\u3002",
    icon: "\u2727"
  },
  {
    id: "neutral_destroy_max_atk",
    name: "\u7834\u5CF0\u5F3A\u97F3",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u7834\u574F\u5BF9\u65B9\u573A\u4E0A\u821E\u53F0\u80FD\u529B\u6700\u9AD8\u7684 1 \u4E2A\u89D2\u8272\uFF08\u89E6\u53D1\u8C22\u5E55\uFF09\u3002",
    flavor: "\u6700\u9AD8\u7684\u90A3\u9762\u65D7\uFF0C\u6700\u5148\u88AB\u98CE\u6298\u65AD\u3002",
    icon: "\u26A1"
  },
  {
    id: "neutral_destroy_min_atk",
    name: "\u65AD\u5F26\u5F31\u97F3",
    color: "white",
    scope: "neutral",
    type: "instant",
    rarity: "SR",
    text: "\u7834\u574F\u5BF9\u65B9\u573A\u4E0A\u821E\u53F0\u80FD\u529B\u6700\u4F4E\u7684 1 \u4E2A\u89D2\u8272\uFF08\u89E6\u53D1\u8C22\u5E55\uFF09\u3002",
    flavor: "\u6700\u7EC6\u7684\u90A3\u6839\u5F26\uFF0C\u6700\u5148\u7EF7\u65AD\u3002",
    icon: "\u2702"
  },
  // ───────────── 苍 桐生茜 专属（8 张） ─────────────
  {
    id: "akane_memory_moonlight",
    name: "\u56DE\u5FC6\u7684\u6708\u5149",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u53D1\u73B0 1 \u5F20\u6765\u81EA\u82CD\u8272\u901A\u7528\u6216\u5176\u4ED6\u82CD\u7CFB\u89D2\u8272\u7684\u5373\u5174\u6CD5\u672F\uFF0C\u7136\u540E\u5C06\u8FD9\u5F20\u6CD5\u672F\u7684 4 \u5F20\u590D\u5236\u6D17\u5165\u724C\u5E93\u3002",
    flavor: "\u201C\u90A3\u665A\u7684\u6708\u8272\u50CF\u4E00\u5F20\u65E7\u8F66\u7968\uFF0C\u5E26\u6211\u56DE\u5230\u8FD8\u6CA1\u8BF4\u518D\u89C1\u7684\u7AD9\u53F0\u3002\u201D",
    icon: "\u263E"
  },
  {
    id: "akane_early_bus",
    name: "\u8D76\u65E9\u73ED-\u6850\u751F\u831C",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "character",
    rarity: "N",
    atk: 100,
    def: 1500,
    text: "\u8C22\u5E55\uFF1A\u968F\u673A\u5C06 1 \u5F20\u5361\u540D\u4E0D\u540C\u4E14\u540D\u5B57\u4E2D\u5E26\u6709\u300C\u6850\u751F\u831C\u300D\u7684\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C\u3002",
    flavor: "\u201C\u7B2C\u4E00\u73ED\u7535\u8F66\u4E0A\u7684\u53F0\u8BCD\uFF0C\u5F80\u5F80\u8BB0\u5F97\u6700\u7262\u3002\u201D",
    icon: "\u266A"
  },
  {
    id: "akane_old_tales_sea",
    name: "\u65E7\u4E8B\u4E0E\u6D77\u98CE",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "instant",
    rarity: "UR",
    key: true,
    text: "\u53D1\u73B0 1 \u5F20\u672C\u5C40\u5BF9\u6218\u4E2D\u4F60\u4F7F\u7528\u8FC7\u7684\u5176\u4ED6\u5373\u5174\u6CD5\u672F\uFF0C\u5C06\u5176\u590D\u5236\u5206\u522B\u7F6E\u5165\u4F60\u7684\u624B\u724C\u3001\u724C\u5E93\u548C\u540E\u53F0\u3002",
    flavor: "\u201C\u98CE\u628A\u65E7\u4E8B\u7FFB\u51FA\u6765\u7684\u65F6\u5019\uFF0C\u522B\u6025\u7740\u5408\u4E0A\u3002\u201D",
    icon: "\u2248"
  },
  {
    id: "akane_opening_curtain",
    name: "\u5F00\u5E55\u66F2-\u6850\u751F\u831C",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "character",
    rarity: "UR",
    key: true,
    relay: 3,
    activate: true,
    atk: 1800,
    def: 1800,
    text: "\u4EA4\u63A5 3\u30021. \u8FD9\u5F20\u5361\u5728\u573A\u65F6\uFF0C\u83B7\u5F97\u7B49\u540C\u4E8E\u4F60\u540E\u53F0\u4E2D\u5361\u540D\u4E0D\u540C\u7684\u6CD5\u672F\u6570\u91CF \xD7 100 \u7684\u821E\u53F0\u80FD\u529B\u548C\u821E\u53F0\u7ECF\u9A8C\u30022. \u53D1\u52A8\uFF1A\u4ECE\u5361\u7EC4\u9009 1 \u5F20\u5373\u5174\u6CD5\u672F\u5361\u7F6E\u5165\u624B\u724C\uFF0C\u7136\u540E\u5C06\u5B83\u7684 1 \u5F20\u590D\u5236\u6D17\u56DE\u5361\u7EC4\u3002",
    flavor: "\u201C\u706F\u4EAE\u4E4B\u524D\uFF0C\u5979\u5DF2\u628A\u6574\u5EA7\u5267\u573A\u8D70\u4E86\u4E00\u904D\u3002\u201D",
    icon: "\u266B"
  },
  {
    id: "akane_celebration_solace",
    name: "\u5E86\u8D3A\u4E0E\u6170\u85C9",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "instant",
    rarity: "R",
    text: "\u83B7\u5F97 2000 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\uFF1B\u672C\u5C40\u5BF9\u6218\u4E2D\u6BCF\u4E2A\u53CB\u65B9\u56DE\u5408\u5F00\u59CB\u65F6\uFF0C\u81EA\u8EAB\u5931\u53BB 500 \u70B9\u6C14\u573A\u3002",
    flavor: "\u201C\u5E86\u8D3A\u662F\u7ED9\u522B\u4EBA\u7684\uFF0C\u6170\u85C9\u8981\u81EA\u5DF1\u4E70\u3002\u201D",
    icon: "\u2661"
  },
  {
    id: "akane_hype_peak",
    name: "\u70ED\u8C03\u9AD8\u6F6E",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "program",
    rarity: "SR",
    activate: true,
    text: "1. \u53CB\u65B9\u573A\u4E0A\u7684\u968F\u4ECE\u56E0\u8FD9\u5F20\u5361\u4EE5\u5916\u7684\u539F\u56E0\u83B7\u5F97\u821E\u53F0\u80FD\u529B\u6216\u821E\u53F0\u7ECF\u9A8C\u65F6\uFF0C\u6BCF\u83B7\u5F97 500 \u70B9\u5C31\u989D\u5916\u83B7\u5F97 200 \u70B9\uFF08\u4E0D\u8DB3 500 \u65F6\u4E0D\u4E0A\u5347\uFF09\u30022. \u53D1\u52A8\uFF1A\u8FD9\u5F20\u5361\u7684 1 \u6548\u679C\u7684\u83B7\u53D6\u989D\u5916\u52A0\u6210\u7684\u6761\u4EF6\u51CF\u5C11 100 \u70B9\uFF08\u6700\u4F4E 200 \u70B9\uFF09\u3002",
    flavor: "\u201C\u526F\u6B4C\u518D\u70ED\u4E00\u70B9\u2014\u2014\u628A\u5FC3\u8DF3\u4E5F\u8C03\u8FDB\u62CD\u5B50\u91CC\uFF01\u201D",
    icon: "\u2726"
  },
  {
    id: "akane_midnight_overtime",
    name: "\u6DF1\u591C\u52A0\u73ED",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "instant",
    rarity: "SR",
    text: "\u652F\u4ED8 500 \u70B9\u6C14\u573A\uFF0C\u62BD 1 \u5F20\u6CD5\u672F\u5361\u5E76\u83B7\u5F97\u5176 1 \u5F20\u590D\u5236\u3002",
    flavor: "\u201C\u672B\u73ED\u8F66\u8FD8\u6CA1\u8D70\uFF0C\u8FD9\u4EFD\u53F0\u672C\u8FD8\u80FD\u518D\u6539\u4E00\u7248\u3002\u201D",
    icon: "\u270E"
  },
  {
    id: "akane_perfect_finale",
    name: "\u5B8C\u7F8E\u8C22\u5E55-\u6850\u751F\u831C",
    color: "blue",
    scope: "character",
    heroId: "hero_akane",
    type: "character",
    rarity: "UR",
    key: true,
    activate: true,
    keywords: ["charm", "haste", "spotlight"],
    atk: 100,
    def: 100,
    text: "\u8FF7\u4EBA\u3001\u901F\u6F14\u3001\u805A\u5149\u30021. \u8FD9\u5F20\u5361\u5728\u624B\u724C\u4E2D\u65F6\uFF0C\u6BCF\u5F53\u4F60\u4F7F\u7528 1 \u5F20\u5373\u5174\u6CD5\u672F\uFF0C\u5C31\u83B7\u5F97 100 \u70B9\u821E\u53F0\u80FD\u529B\u548C 100 \u70B9\u821E\u53F0\u7ECF\u9A8C\u30022. \u53D1\u52A8\uFF1A\u8FD9\u5F20\u5361\u6BCF\u6709 1000 \u70B9\u821E\u53F0\u80FD\u529B\uFF0C\u5C31\u51CF\u5C11\u5BF9\u65B9 100 \u70B9\u6C14\u573A\uFF1B\u6BCF\u6709 500 \u70B9\u821E\u53F0\u80FD\u529B\uFF0C\u5C31\u589E\u52A0\u5DF1\u65B9\u5076\u50CF 100 \u70B9\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    flavor: "\u201C\u6BCF\u4E00\u675F\u8FFD\u5149\u90FD\u8BB0\u5F97\u5979\u7684\u4F4D\u7F6E\u3002\u201D",
    icon: "\u2727"
  }
];
var CARD_MAP = Object.fromEntries(
  CARDS.map((c) => [c.id, c])
);
function discoverBlueSpellPool(excludeCardId) {
  return CARDS.filter((c) => c.color === "blue" && c.type !== "character" && c.id !== excludeCardId);
}
function discoverNeutralSpellPool(excludeCardId) {
  return CARDS.filter(
    (c) => c.scope === "neutral" && c.type !== "character" && !c.unitTag && c.id !== excludeCardId
  );
}
function discoverBlueInstantForAkanePool() {
  return CARDS.filter(
    (c) => c.color === "blue" && c.type === "instant" && !(c.scope === "character" && c.heroId === "hero_akane")
  );
}
function maxMarksOf(cardId) {
  return CARD_MAP[cardId]?.maxMarks ?? MAX_MARKS;
}
var HEROES = [
  {
    id: "hero_nagisa",
    name: "\u548C\u6CC9 \u6E1A",
    color: "red",
    title: "\u6696\u6D41\u53A8\u5A18",
    colorLabel: "\u6843",
    skillName: "\u62A5\u6069\u7684\u56DE\u793C",
    skillText: "\u6458\u9664\u81EA\u5DF1\u573A\u4E0A\u7684 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF0C\u7136\u540E\u9009\u62E9 1 \u9879\uFF1A\u4E3A\u81EA\u5DF1\u56DE\u590D 500 \u70B9\u6C14\u573A\uFF0C\u6216\u62BD 1 \u5F20\u724C\u3002",
    icon: "\u2740",
    quote: "\u201C\u628A\u88AB\u5E2E\u52A9\u8FC7\u7684\u6BCF\u4E00\u4EFD\u5FC3\u610F\uFF0C\u90FD\u505A\u6210\u70ED\u817E\u817E\u7684\u6599\u7406\u8FD8\u7ED9\u5927\u5BB6\u3002\u201D"
  },
  {
    id: "hero_rinne",
    name: "\u5929\u9699 \u51DB\u97F3",
    color: "yellow",
    title: "\u96F7\u5149\u6B4C\u59EC",
    colorLabel: "\u6A59",
    skillName: "\u96F7\u9E23\u84C4\u80FD",
    skillText: "\u88AB\u52A8\uFF1A\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u4E3A\u81EA\u8EAB\u589E\u52A0 100 \xD7 \u573A\u4E0A\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\u6570\u91CF \u7684\u6C14\u573A\uFF08\u53EF\u4EE5\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    passiveSkill: true,
    icon: "\u26A1",
    quote: "\u201C\u96E8\u505C\u4E4B\u524D\uFF0C\u8BA9\u6574\u5EA7\u821E\u53F0\u90FD\u542C\u89C1\u6211\u7684\u96F7\u58F0\u3002\u201D"
  },
  {
    id: "hero_mio",
    name: "\u6708\u57CE \u6FAA",
    color: "blue",
    title: "\u6708\u4E0B\u6B4C\u59EC",
    colorLabel: "\u82CD",
    skillName: "\u6708\u4E0B\u4F4E\u8BED",
    skillText: "\u62BD 1 \u5F20\u724C\uFF0C\u7136\u540E\u9009\u62E9 1 \u5F20\u624B\u724C\u5F03\u7F6E\u3002",
    icon: "\u263E",
    quote: "\u201C\u4E0B\u4E00\u6B21\u706F\u5149\u4EAE\u8D77\u65F6\uFF0C\u6211\u60F3\u6F14\u4E00\u4E2A\u5C5E\u4E8E\u81EA\u5DF1\u7684\u6545\u4E8B\u3002\u201D"
  },
  {
    id: "hero_kihou",
    name: "\u795E\u5BAB\u5BFA \u5176\u65B9",
    color: "purple",
    title: "\u96FE\u591C\u6B4C\u59EC",
    colorLabel: "\u5807",
    skillName: "\u96FE\u6C14\u5F25\u6F2B",
    skillText: "\u4E3A\u654C\u65B9\u5076\u50CF\u65BD\u52A0 1 \u5C42\u96FE\u6C14\u6307\u793A\u7269\uFF1B\u5F53\u654C\u65B9\u5076\u50CF\u5DF2\u6709 22 \u5C42\u96FE\u6C14\u6307\u793A\u7269\u65F6\uFF0C\u76F4\u63A5\u83B7\u5F97\u672C\u573A\u5BF9\u6218\u7684\u80DC\u5229\u3002",
    icon: "\u263E",
    quote: "\u201C\u96FE\u8D77\u65F6\uFF0C\u8BF7\u628A\u6700\u540E\u4E00\u76CF\u706F\u7559\u7ED9\u6211\u3002\u201D"
  },
  {
    id: "hero_akane",
    name: "\u6850\u751F \u831C",
    color: "blue",
    title: "\u804C\u573A\u6B4C\u59EC",
    colorLabel: "\u82CD",
    skillName: "\u6289\u62E9",
    skillText: "\u9009\u62E9 1 \u9879\uFF1A\u81EA\u5DF1\u573A\u4E0A\u7684\u6240\u6709\u89D2\u8272\u83B7\u5F97 200 \u821E\u53F0\u80FD\u529B\uFF1B\u6216\u81EA\u5DF1\u573A\u4E0A\u7684\u6240\u6709\u89D2\u8272\u83B7\u5F97 200 \u821E\u53F0\u7ECF\u9A8C\u3002",
    icon: "\u2726",
    quote: "\u201C\u628A\u65E9\u73ED\u7535\u8F66\u548C\u6DF1\u591C\u52A0\u73ED\uFF0C\u90FD\u5531\u6210\u53EA\u5C5E\u4E8E\u5927\u4EBA\u7684\u821E\u53F0\u3002\u201D"
  }
];
var HERO_MAP = Object.fromEntries(
  HEROES.map((h) => [h.id, h])
);
var TOKENS = {
  token_stick: {
    id: "token_stick",
    name: "\u8367\u5149\u68D2",
    color: "yellow",
    atk: 0,
    def: 500,
    keywords: ["spotlight", "flash"],
    text: "\u805A\u5149\u3001\u5FEB\u95EA\uFF1A\u767B\u573A\u7684\u4E0B\u4E2A\u6211\u65B9\u56DE\u5408\u7ED3\u675F\u65F6\uFF0C\u6216\u653B\u51FB\u4E00\u6B21\u540E\u79BB\u573A\u3002\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u65E0\u6548\u679C\u3002",
    icon: "\u2606"
  },
  token_sub: {
    id: "token_sub",
    name: "\u66FF\u8865",
    color: "white",
    atk: 500,
    def: 1e3,
    keywords: [],
    text: "\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u65E0\u6548\u679C\u3002",
    icon: "\u25C6"
  },
  token_copy: {
    id: "token_copy",
    name: "\u66FF\u8EAB",
    color: "purple",
    atk: 0,
    def: 0,
    keywords: [],
    text: "\u590D\u5236 1 \u4E2A\u53CB\u65B9\u89D2\u8272\u7684\u5F53\u524D\u821E\u53F0\u80FD\u529B\u4E0E\u821E\u53F0\u7ECF\u9A8C\uFF1B\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u65E0\u6548\u679C\u3002",
    icon: "\u2756"
  }
};
function isCardInHeroPool(card, heroId) {
  const hero = HERO_MAP[heroId];
  if (!hero) return false;
  if (card.scope === "neutral") {
    if (!card.unitTag) return true;
    const unit = UNIT_META[card.unitTag];
    return !!unit && unit.members.includes(hero.name.replace(/\s+/g, ""));
  }
  if (card.scope === "color") return card.color === hero.color;
  return card.heroId === heroId;
}
function cardsForHero(heroId) {
  return CARDS.filter((c) => isCardInHeroPool(c, heroId));
}
function maxCopies(card) {
  return card.key ? 1 : 3;
}
function validateDeck(heroId, cardIds, options) {
  const errors = [];
  const hero = HERO_MAP[heroId];
  if (!hero) return { ok: false, errors: [`\u672A\u77E5\u82F1\u96C4\uFF1A${heroId}`] };
  if (cardIds.length !== DECK_SIZE) {
    errors.push(`\u5361\u7EC4\u9700\u8981\u6B63\u597D ${DECK_SIZE} \u5F20\uFF08\u5F53\u524D ${cardIds.length} \u5F20\uFF09`);
  }
  const counts = /* @__PURE__ */ new Map();
  for (const id of cardIds) {
    const def = CARD_MAP[id];
    if (!def) {
      errors.push(`\u672A\u77E5\u5361\u724C\uFF1A${id}`);
      continue;
    }
    if (!isCardInHeroPool(def, heroId)) {
      if (def.scope === "neutral" && def.unitTag) {
        const unit = UNIT_META[def.unitTag];
        errors.push(
          `\u300C${def.name}\u300D\u5E26\u6709\u7EC4\u5408\u6807\u8BB0\u300C${def.unitTag}\u300D\uFF0C\u4EC5\u9650 ${unit?.members.join(" / ") ?? def.unitTag} \u643A\u5E26`
        );
      } else {
        errors.push(`\u300C${def.name}\u300D\u4E0D\u5728 ${hero.name} \u7684\u53EF\u6784\u7B51\u5361\u6C60\u4E2D`);
      }
    }
    if (def.unlockEpisodeId && options?.unlockedStoryCardIds && !options.unlockedStoryCardIds.includes(id)) {
      errors.push(`\u300C${def.name}\u300D\u4E3A\u5267\u60C5\u89E3\u9501\u5361\uFF0C\u9700\u5148\u5728\u653E\u6620\u9986\u5B8C\u6574\u770B\u5B8C\u300A\u6708\u57CE\u6FAA\u7BC7 01\u300B\u540E\u89E3\u9501`);
    }
    counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  for (const [id, n] of counts) {
    const def = CARD_MAP[id];
    if (!def) continue;
    const max = maxCopies(def);
    if (n > max) errors.push(`\u300C${def.name}\u300D\u6700\u591A\u5E26 ${max} \u5F20\uFF08\u5F53\u524D ${n} \u5F20\uFF09`);
  }
  return { ok: errors.length === 0, errors: Array.from(new Set(errors)) };
}
function buildDemoDeck(heroId) {
  const hero = HERO_MAP[heroId];
  if (!hero) throw new Error(`\u672A\u77E5\u82F1\u96C4\uFF1A${heroId}`);
  const pool = cardsForHero(heroId);
  const list = [];
  const pushCard = (card) => {
    for (let i = 0; i < maxCopies(card); i++) list.push(card.id);
  };
  for (const card of pool.filter((c) => c.scope === "character" && !c.unlockEpisodeId)) pushCard(card);
  for (const card of pool.filter((c) => c.scope === "color")) pushCard(card);
  const neutral = pool.filter((c) => c.scope === "neutral");
  let remaining = DECK_SIZE - list.length;
  for (let round = 0; round < 3 && remaining > 0; round++) {
    for (const card of neutral) {
      if (remaining <= 0) break;
      list.push(card.id);
      remaining -= 1;
    }
  }
  return list.slice(0, DECK_SIZE);
}

// src/net/protocol.ts
var PROTOCOL_VERSION = 1;
function fnv1a(input) {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}
var POOL_FINGERPRINT = fnv1a(
  [...CARDS.map((c) => c.id).sort(), ...HEROES.map((h) => h.id).sort()].join("|")
);
var NET_VERSION = `p${PROTOCOL_VERSION}-${POOL_FINGERPRINT}`;
var ROOM_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
var ROOM_CODE_LENGTH = 5;
function normalizeRoomCode(raw) {
  return raw.toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/O/g, "0").replace(/I/g, "1").replace(/L/g, "1").slice(0, ROOM_CODE_LENGTH);
}
function isValidRoomCode(code) {
  return code.length === ROOM_CODE_LENGTH && [...code].every((ch) => ROOM_CODE_ALPHABET.includes(ch));
}
var DEFAULT_DUEL_CONFIG = { turnSeconds: 300 };
var DEFAULT_BJ_CONFIG = {
  laps: 1,
  thinkSeconds: 0,
  maxSeats: 4
};

// src/game/keywords.ts
var TERM_LABELS = {
  marks: "\u559D\u5F69\u6807\u8BB0",
  mood: "\u9AD8\u626C"
};
var GLOSSARY = [
  {
    id: "spotlight",
    label: "\u805A\u5149",
    modes: ["duel", "tour"],
    desc: "\u5BF9\u624B\u573A\u4E0A\u5B58\u5728\u5E26\u300C\u805A\u5149\u300D\u7684\u89D2\u8272\u65F6\uFF1A\u4E0D\u80FD\u76F4\u63A5\u653B\u51FB\u5BF9\u65B9\u82F1\u96C4\uFF0C\u4E14\u653B\u51FB\u89D2\u8272\u65F6\u5FC5\u987B\u4F18\u5148\u9009\u62E9\u5E26\u300C\u805A\u5149\u300D\u7684\u89D2\u8272\u3002",
    tourDesc: "\u654C\u65B9\u8FCE\u51FB\u65F6\uFF0C\u5E26\u300C\u805A\u5149\u300D\u7684\u89D2\u8272\u5FC5\u987B\u4F18\u5148\u88AB\u9009\u4E3A\u8FCE\u51FB\u89D2\u8272\uFF08\u591A\u6BB5\u538B\u529B\u8981\u5206\u522B\u9009\u62E9\uFF0C\u540C\u4E00\u89D2\u8272\u53EF\u8FDE\u7EED\u8FCE\u51FB\uFF09\u3002"
  },
  {
    id: "haste",
    label: "\u901F\u6F14",
    modes: ["duel", "tour"],
    desc: "\u767B\u573A\u5F53\u56DE\u5408\u4E0D\u53D7\u300C\u4F11\u6B62\u300D\u5F71\u54CD\uFF0C\u53EF\u7ACB\u5373\u653B\u51FB\u6216\u5207\u6362\u8868\u793A\u5F62\u5F0F\uFF1B\u4F46\u767B\u573A\u5F53\u56DE\u5408\u53EA\u80FD\u653B\u51FB\u654C\u65B9\u89D2\u8272\u6216\u5207\u6362\u8868\u793A\u5F62\u5F0F\uFF0C\u4E0D\u80FD\u76F4\u63A5\u653B\u51FB\u5BF9\u65B9\u82F1\u96C4\u3002",
    tourDesc: "\u767B\u573A\u5F53\u56DE\u5408\u4E0D\u53D7\u300C\u4F11\u6B62\u300D\u5F71\u54CD\uFF0C\u53EF\u7ACB\u5373\u653B\u51FB\u654C\u65B9\u6216\u5207\u6362\u8868\u793A\u5F62\u5F0F\uFF08\u5DE1\u6F14\u6CA1\u6709\u654C\u65B9\u89D2\u8272\u533A\uFF0C\u4E0D\u53D7\u5171\u6F14\u300C\u767B\u573A\u5F53\u56DE\u5408\u4E0D\u80FD\u76F4\u63A5\u653B\u51FB\u82F1\u96C4\u300D\u7684\u9650\u5236\uFF09\u3002"
  },
  {
    id: "charm",
    label: "\u8FF7\u4EBA",
    modes: ["duel", "tour"],
    desc: "\u6B64\u89D2\u8272\u653B\u51FB\u9020\u6210\u7684\u4F24\u5BB3\u5B9E\u9645\u6263\u5230\u5BF9\u65B9\u6C14\u573A\u4E0A\u540E\uFF0C\u5DF1\u65B9\u82F1\u96C4\u56DE\u590D\u7B49\u91CF\u6C14\u573A\uFF08\u76F4\u63A5\u653B\u51FB\u4E0E\u7834\u9632\u4F24\u5BB3\u5747\u89E6\u53D1\uFF0C\u56DE\u590D\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002",
    tourDesc: "\u6B64\u89D2\u8272\u653B\u51FB\u9020\u6210\u7684\u4F24\u5BB3\u5B9E\u9645\u6263\u5230\u654C\u65B9\u58F0\u52BF\u4E0A\u540E\uFF0C\u4E3A\u5DF1\u65B9\u56DE\u590D\u7B49\u91CF\u6C14\u573A\uFF08\u56DE\u590D\u4E0D\u8D85\u8FC7\u4E0A\u9650\uFF09\u3002"
  },
  {
    id: "flash",
    label: "\u5FEB\u95EA",
    modes: ["duel", "tour"],
    desc: "\u5E26\u6B64\u5173\u952E\u8BCD\u7684\u89D2\u8272\u5728\u300C\u767B\u573A\u7684\u4E0B\u4E2A\u6211\u65B9\u56DE\u5408\u7ED3\u675F\u65F6\u300D\u6216\u300C\u653B\u51FB\u4E00\u6B21\u540E\u300D\u79BB\u573A\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09\uFF1A\u653B\u51FB\u540E\u79BB\u573A\u5728\u653B\u51FB\u7ED3\u7B97\u5B8C\u6BD5\u540E\u7ACB\u5373\u5904\u7406\uFF1B\u56DE\u5408\u7ED3\u675F\u65F6\u79BB\u573A\u665A\u4E8E\u56DE\u5408\u7ED3\u675F\u6548\u679C\u3002Token \u76F4\u63A5\u6D88\u5931\uFF1B\u8BF4\u660E\u4E2D\u5199\u660E\u6DF7\u6D17\u56DE\u5361\u7EC4\u7684\u89D2\u8272\u6309\u5176\u8BF4\u660E\u5904\u7406\uFF0C\u5176\u4ED6\u89D2\u8272\u5361\u9001\u5165\u540E\u53F0\u3002",
    tourDesc: "\u5E26\u6B64\u5173\u952E\u8BCD\u7684\u89D2\u8272\u5728\u300C\u767B\u573A\u7684\u4E0B\u4E2A\u6211\u65B9\u56DE\u5408\u7ED3\u675F\u65F6\u300D\u6216\u300C\u653B\u51FB\u4E00\u6B21\u540E\u300D\u79BB\u573A\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55 / \u540E\u53F0\u7B14\u8BB0\uFF09\uFF1A\u5904\u7406\u65F6\u70B9\u540C\u5171\u6F14\uFF1BToken \u76F4\u63A5\u6D88\u5931\uFF0C\u5199\u660E\u6DF7\u6D17\u56DE\u5361\u7EC4\u7684\u89D2\u8272\u6309\u5176\u8BF4\u660E\u5904\u7406\uFF0C\u5176\u4ED6\u89D2\u8272\u5361\u9001\u5165\u540E\u53F0\u3002"
  },
  {
    id: "pierce",
    label: "\u7834\u9632",
    modes: ["duel"],
    desc: "\u653B\u51FB\u88AB\u5B88\u5907\u8868\u793A\u7684\u89D2\u8272\u6321\u4E0B\u3001\u4E14\u81EA\u8EAB\u821E\u53F0\u80FD\u529B\u9AD8\u4E8E\u5176\u821E\u53F0\u7ECF\u9A8C\u65F6\uFF0C\u5C06\u8D85\u51FA\u7684\u5DEE\u503C\u4F5C\u4E3A\u6218\u6597\u4F24\u5BB3\u7ED9\u4E88\u5BF9\u65B9\u82F1\u96C4\uFF08\u76EE\u6807\u4ECD\u88AB\u7834\u574F\uFF09\u3002\u6CE8\u610F\u4E0E\u5DE1\u6F14\u72B6\u6001\u300C\u7834\u9632\u300D\u533A\u5206\u3002"
  },
  {
    id: "critical",
    label: "\u5782\u5371",
    modes: ["duel", "tour"],
    desc: "\u6761\u4EF6\u89E6\u53D1\u8BCD\uFF1A\u5DF1\u65B9\u6C14\u573A\u4E0D\u8DB3\u4E0A\u9650\u7684\u4E00\u534A\uFF08\u5F53\u524D\u6C14\u573A \uFF1C \u4E0A\u9650\u7684\u4E00\u534A\uFF09\u65F6\uFF0C\u5E26\u6709\u300C\u5782\u5371\uFF1A\u300D\u6807\u8BB0\u7684\u540E\u7EED\u6548\u679C\u624D\u4F1A\u89E6\u53D1 / \u751F\u6548\u3002\u5728\u6548\u679C\u7ED3\u7B97\u5230\u300C\u5782\u5371\uFF1A\u300D\u6761\u6B3E\u65F6\u68C0\u67E5\u5F53\u65F6\u7684\u6C14\u573A\uFF08\u5148\u7ED3\u7B97\u540C\u4E00\u6548\u679C\u4E2D\u7684\u652F\u4ED8\u3001\u6263\u9664\u7B49\u524D\u540E\u7EED\u64CD\u4F5C\uFF09\u3002"
  },
  {
    id: "activate",
    label: "\u53D1\u52A8",
    modes: ["duel", "tour"],
    desc: "\u4E3B\u52A8\u6548\u679C\u5173\u952E\u8BCD\uFF1A\u5E26\u6709\u300C\u53D1\u52A8\uFF1A\u300D\u7684\u89D2\u8272\u3001\u8282\u76EE\u6CD5\u672F\u6216\u573A\u5730\u6CD5\u672F\u5728\u573A\u4E0A\u65F6\uFF0C\u6BCF\u4E2A\u4F60\u7684\u56DE\u5408\u53EF\u4EE5\u4E3B\u52A8\u53D1\u52A8 1 \u6B21\u5176\u540E\u7EED\u6548\u679C\uFF08\u6BCF\u5F20\u5361\u5404\u81EA\u6BCF\u56DE\u5408 1 \u6B21\uFF0C\u5230\u4F60\u7684\u4E0B\u4E2A\u56DE\u5408\u5F00\u59CB\u65F6\u91CD\u7F6E\uFF09\u3002"
  },
  {
    id: "discover",
    label: "\u53D1\u73B0",
    modes: ["duel", "tour"],
    desc: "\u4ECE\u6307\u5B9A\u724C\u6C60\u4E2D\u968F\u673A\u5C55\u793A 3 \u5F20\u4E0D\u540C\u7684\u5361\u724C\uFF0C\u9009\u62E9 1 \u5F20\u52A0\u5165\u624B\u724C\uFF08\u724C\u6C60\u4E0D\u8DB3 3 \u5F20\u65F6\u5C55\u793A\u5168\u90E8\uFF09\u3002\u53D1\u73B0\u751F\u6210\u7684\u5361\u724C\u4E0D\u53D6\u81EA\u5361\u7EC4\uFF0C\u4E5F\u4E0D\u6D88\u8017\u5361\u7EC4\u4E2D\u7684\u5361\u724C\u3002",
    tourDesc: "\u4ECE\u6307\u5B9A\u724C\u6C60\u4E2D\u968F\u673A\u5C55\u793A 3 \u5F20\u4E0D\u540C\u7684\u5361\u724C\uFF0C\u9009\u62E9 1 \u5F20\u52A0\u5165\u624B\u724C\uFF08\u724C\u6C60\u4E0D\u8DB3 3 \u5F20\u65F6\u5C55\u793A\u5168\u90E8\uFF1B\u4EE5\u57FA\u7840\u7248\u751F\u6210\uFF0C\u4E0D\u53D6\u81EA\u724C\u5E93\uFF09\u3002"
  },
  {
    id: "tideCounter",
    label: "\u6F6E\u6C50\u6307\u793A\u7269",
    modes: ["duel", "tour"],
    desc: "\u8282\u76EE\u6CD5\u672F\u4E0A\u7684\u6307\u793A\u7269\uFF1A\u6BCF\u70B9\u6F6E\u6C50\u6307\u793A\u7269\u5728\u6301\u6709\u8005\u56DE\u5408\u5F00\u59CB\u65F6\u4E3A\u5176\u6062\u590D 100 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u6C14\u573A\u4E0A\u9650\uFF09\uFF1B\u8282\u76EE\u6CD5\u672F\u79BB\u573A\u65F6\u5176\u4E0A\u7684\u6F6E\u6C50\u6307\u793A\u7269\u4E00\u5E76\u6D88\u5931\u3002"
  },
  {
    id: "relay",
    label: "\u4EA4\u63A5 N",
    modes: ["duel", "tour"],
    desc: "\u767B\u573A\u6761\u4EF6\u5173\u952E\u8BCD\uFF1A\u767B\u573A\u65F6\u5C06 N \u4E2A\u5176\u4ED6\u5DF1\u65B9\u89D2\u8272\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09\uFF0C\u5426\u5219\u4E0D\u80FD\u767B\u573A\u3002\u4EA4\u63A5\u767B\u573A\u8BA1\u5165\u6BCF\u56DE\u5408 1 \u6B21\u5E38\u89C4\u767B\u573A\u3002"
  },
  {
    id: "death",
    label: "\u8C22\u5E55",
    modes: ["duel", "tour"],
    desc: "\u89E6\u53D1\u8BCD\uFF1A\u62E5\u6709\u300C\u8C22\u5E55\uFF1A\u300D\u6548\u679C\u7684\u89D2\u8272\u88AB\u6218\u6597\u7834\u574F\u6216\u56E0\u5361\u724C\u6548\u679C\u88AB\u7834\u574F\u65F6\u89E6\u53D1\u3002\u56E0\u4EA4\u63A5\u3001\u9001\u5165\u540E\u53F0\u3001\u5FEB\u95EA\u79BB\u573A\u7B49\u975E\u7834\u574F\u65B9\u5F0F\u79BB\u573A\u4E0D\u89E6\u53D1\u3002"
  },
  {
    id: "duration",
    label: "\u6301\u7EED N",
    modes: ["duel", "tour"],
    desc: "\u6CD5\u672F\u5173\u952E\u8BCD\uFF08\u8282\u76EE / \u573A\u5730\uFF09\uFF1A\u5DF1\u65B9\u56DE\u5408\u5F00\u59CB\u65F6\u8BA1\u6570 -1\uFF1B\u8BA1\u6570\u5F52\u96F6\u540E\uFF0C\u5728\u8BE5\u56DE\u5408\u7ED3\u675F\u9636\u6BB5\u7ED3\u675F\u540E\u7834\u574F\uFF08\u5171\u6F14\u8FDB\u5165\u540E\u53F0\uFF0C\u5DE1\u6F14\u8FDB\u5165\u5F03\u724C\u5806\uFF09\u3002"
  },
  {
    id: "dormant",
    label: "\u4F11\u7720 N",
    modes: ["duel", "tour"],
    desc: "\u5173\u952E\u8BCD\uFF08\u5E26\u6709\u300C\u53D1\u52A8\u300D\u6548\u679C\u7684\u89D2\u8272 / \u8282\u76EE / \u573A\u5730\uFF09\uFF1A\u53D1\u52A8\u6548\u679C\u6267\u884C\u540E\u8FDB\u5165\u4F11\u7720\uFF0C\u63A5\u4E0B\u6765 N \u4E2A\u5DF1\u65B9\u56DE\u5408\u4E0D\u80FD\u518D\u6B21\u53D1\u52A8\u300C\u53D1\u52A8\u300D\u6548\u679C\uFF1B\u7ECF\u8FC7 N \u4E2A\u5DF1\u65B9\u56DE\u5408\u540E\u81EA\u52A8\u6062\u590D\uFF0C\u65E0\u9700\u989D\u5916\u884C\u52A8\u3002\u6CA1\u6709\u300C\u4F11\u7720 N / \u4F11\u7720 X\u300D\u7684\u53D1\u52A8\u5361\u6BCF\u56DE\u5408\u53EF\u53D1\u52A8 1 \u6B21\u3002\u300C\u4F11\u7720 X\u300D\u4E0D\u56FA\u5B9A\u56DE\u5408\u6570\uFF0C\u800C\u662F\u5728\u56DE\u5408\u7ED3\u675F\u65F6\u6309\u672C\u56DE\u5408\u5B9E\u9645\u4F7F\u7528\u7684\u989D\u5916\u767B\u573A\u6B21\u6570\u83B7\u5F97\u7B49\u91CF\u4F11\u7720\u56DE\u5408\uFF08\u672A\u989D\u5916\u767B\u573A\u5219\u4E0D\u8FDB\u5165\u4F11\u7720\uFF09\u3002"
  },
  {
    id: "key",
    label: "KEY \u4E3B\u5F79",
    modes: ["duel", "tour"],
    desc: "\u6784\u7B51\u8BCD\u6761\uFF1A\u540C\u540D KEY \u5361\u5728\u5361\u7EC4\u4E2D\u6700\u591A\u6295\u5165 1 \u5F20\uFF1B\u901A\u5E38\u4E3A\u5361\u7EC4\u7684\u6838\u5FC3\u4E3B\u5F79\u724C\u3002"
  },
  {
    id: "oncePerTurn",
    label: "\u6BCF\u56DE\u5408 1 \u6B21",
    modes: ["duel", "tour"],
    desc: "\u9650\u5236\u8BCD\u6761\uFF1A\u8BE5\u6548\u679C\u5728\u6BCF\u4E2A\u4F60\u7684\u56DE\u5408\u4E2D\u53EA\u80FD\u89E6\u53D1 / \u4F7F\u7528 1 \u6B21\uFF08\u6309\u6765\u6E90\u5206\u522B\u8BA1\u6570\uFF09\uFF0C\u5230\u4F60\u7684\u4E0B\u4E2A\u56DE\u5408\u5F00\u59CB\u65F6\u91CD\u7F6E\u3002"
  },
  {
    id: "marks",
    label: TERM_LABELS.marks,
    modes: ["duel", "tour"],
    desc: "\u89D2\u8272\u8EAB\u4E0A\u7684\u6807\u8BB0\uFF1A\u6BCF\u679A\u4F7F\u8BE5\u89D2\u8272\u821E\u53F0\u80FD\u529B +500\uFF0C\u6BCF\u540D\u89D2\u8272\u9ED8\u8BA4\u6700\u591A 3 \u679A\uFF08\u300C\u6C34\u4E0B\u821E\u53F0-\u548C\u6CC9\u6E1A\u300D\u6700\u591A 5 \u679A\uFF09\uFF0C\u6C38\u4E45\u6709\u6548\uFF08\u4E0D\u4F1A\u968F\u56DE\u5408\u7ED3\u675F\u6E05\u9664\uFF09\u3002"
  },
  {
    id: "clearflow",
    label: "\u6E05\u900F",
    modes: ["duel", "tour"],
    desc: "\u5173\u952E\u8BCD\uFF1A\u5E26\u6709\u300C\u6E05\u900F\u300D\u7684\u89D2\u8272\u653B\u51FB\u5E76\u7834\u574F\u5B88\u5907\u8868\u793A\u7684\u89D2\u8272\u65F6\uFF0C\u4F7F\u5BF9\u65B9\u51CF\u5C11\u7B49\u540C\u4E8E\u300C\u8BE5\u653B\u51FB\u8005\u821E\u53F0\u80FD\u529B \u2212 \u88AB\u653B\u51FB\u89D2\u8272\u821E\u53F0\u7ECF\u9A8C\u300D\u5DEE\u503C\u7684\u6218\u6597\u4F24\u5BB3\uFF08\u5DEE\u503C \u22640 \u65F6\u4E0D\u6263\u51CF\uFF09\u3002",
    tourDesc: "\u5173\u952E\u8BCD\uFF08\u5171\u6F14\u6218\u6597\u673A\u5236\uFF09\uFF1A\u5171\u6F14\u9762\u4E2D\uFF0C\u5E26\u300C\u6E05\u900F\u300D\u7684\u89D2\u8272\u653B\u51FB\u5E76\u7834\u574F\u5B88\u5907\u8868\u793A\u89D2\u8272\u65F6\uFF0C\u4EE5\u53CC\u65B9\u5DEE\u503C\u5BF9\u5BF9\u65B9\u9020\u6210\u6218\u6597\u4F24\u5BB3\uFF1B\u5DE1\u6F14\u9762\u6309\u8BE5\u5361\u72EC\u7ACB\u5DE1\u6F14\u9762\u6548\u679C\u7ED3\u7B97\u3002"
  },
  {
    id: "cheerCounter",
    label: "\u559D\u5F69\u6307\u793A\u7269",
    modes: ["duel", "tour"],
    desc: "\u8282\u76EE\u6CD5\u672F\u4E0A\u7684\u6307\u793A\u7269\uFF1A\u6BCF\u4E2A\u559D\u5F69\u6307\u793A\u7269\u4E3A\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u89D2\u8272\u63D0\u4F9B +100 \u821E\u53F0\u80FD\u529B\u4E0E +100 \u821E\u53F0\u7ECF\u9A8C\uFF1B\u8282\u76EE\u6CD5\u672F\u79BB\u573A\u65F6\u5176\u4E0A\u7684\u559D\u5F69\u6307\u793A\u7269\u4E00\u5E76\u6D88\u5931\u3002",
    tourDesc: "\u8282\u76EE\u6CD5\u672F\u4E0A\u7684\u6307\u793A\u7269\uFF1A\u6BCF\u4E2A\u559D\u5F69\u6307\u793A\u7269\u4E3A\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u89D2\u8272\u63D0\u4F9B +100 \u821E\u53F0\u80FD\u529B\u4E0E +100 \u821E\u53F0\u7ECF\u9A8C\uFF08\u542B Token\uFF1B\u300C\u6708\u4E0B\u6F6D-\u548C\u6CC9\u6E1A\u300D\u53D7\u5230\u7684\u589E\u76CA\u7FFB\u500D\uFF09\uFF1B\u8282\u76EE\u6CD5\u672F\u79BB\u573A\u65F6\u4E00\u5E76\u6D88\u5931\u3002"
  },
  {
    id: "mood",
    label: TERM_LABELS.mood,
    modes: ["tour"],
    desc: `\u5DE1\u6F14\u72B6\u6001\uFF1A\u6BCF\u5C42\u4F7F\u4F60\u7684\u4F24\u5BB3\u3001\u6C14\u573A\u56DE\u590D\u3001\u724C\u9762\u5199\u660E\u7684\u821E\u53F0\u80FD\u529B / \u821E\u53F0\u7ECF\u9A8C\u6570\u503C\u589E\u51CF +50%\uFF0C\u4E0A\u9650 3 \u5C42\uFF1B\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\u6E05\u7A7A\uFF08\u4E0D\u5F71\u54CD${TERM_LABELS.marks}\u4E0E\u5C5E\u6027\u5E38\u9A7B\u52A0\u6210\uFF09\u3002`
  },
  {
    id: "break",
    label: "\u7834\u9632",
    modes: ["tour"],
    desc: "\u5DE1\u6F14\u72B6\u6001\uFF1A\u654C\u65B9\u53D7\u5230\u7684\u4F24\u5BB3 +50%\uFF0C\u654C\u65B9\u56DE\u5408\u7ED3\u675F\u65F6 -1 \u5C42\u3002\u6CE8\u610F\u4E0E\u5171\u6F14\u9884\u7559\u5173\u952E\u8BCD\u300C\u7834\u9632\u300D\u540C\u540D\u4F46\u673A\u5236\u4E0D\u540C\u3002"
  },
  {
    id: "weak",
    label: "\u865A\u5F31",
    modes: ["tour"],
    desc: "\u5DE1\u6F14\u72B6\u6001\uFF1A\u654C\u65B9\u300C\u538B\u529B\u300D\u4F24\u5BB3 -25%\uFF0C\u654C\u65B9\u56DE\u5408\u7ED3\u675F\u65F6 -1 \u5C42\u3002"
  },
  {
    id: "accident",
    label: "\u4E8B\u6545\u724C",
    modes: ["tour"],
    desc: "\u5DE1\u6F14\u4E13\u5C5E\u72B6\u6001\u724C\uFF1A\u4E0D\u53EF\u6253\u51FA\u3001\u5360 1 \u4E2A\u624B\u724C\u4F4D\uFF1B\u90E8\u5206\u4E8B\u6545\u724C\u5728\u56DE\u5408\u7ED3\u675F\u65F6\u7ED9\u4E88\u60E9\u7F5A\uFF1B\u6218\u6597\u7ED3\u675F\u65F6\u81EA\u52A8\u6E05\u9664\uFF08\u88AB\u4E8B\u4EF6\u6C38\u4E45\u52A0\u5165\u724C\u7EC4\u7684\u9664\u5916\uFF09\u3002"
  }
];
var GLOSSARY_MAP = Object.fromEntries(
  GLOSSARY.map((e) => [e.id, e])
);
function isCriticalAura(aura, maxAura) {
  return aura < maxAura / 2;
}

// src/game/engine.ts
var other = (p) => p === 0 ? 1 : 0;
function decideFirstSeat(seed) {
  let x = seed >>> 0 ^ 2654435769;
  x = Math.imul(x ^ x >>> 16, 2246822507);
  x ^= x >>> 13;
  x = Math.imul(x, 3266489909);
  x ^= x >>> 16;
  return (x >>> 0) % 2 === 0 ? 0 : 1;
}
var isEnded = (state) => state.phase === "ended";
var positionLabel = (p) => p === "attack" ? "\u653B\u51FB\u8868\u793A" : "\u5B88\u5907\u8868\u793A";
function rand(state) {
  state.rngState = state.rngState + 1831565813 >>> 0;
  let t = state.rngState;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
function shuffle(state, list) {
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(rand(state) * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
}
function heroOf(state, player) {
  return HERO_MAP[state.players[player].heroId];
}
function nameOf(state, player) {
  return heroOf(state, player)?.name ?? PLAYER_LABEL[player];
}
function unitsOf(state, player) {
  return state.players[player].units.filter((u) => u !== null);
}
function atkOf(unit) {
  const cheer = unit.cheerAtkBuff ?? 0;
  const kaika = unit.kaikaBonus ?? 0;
  if (unit.cardId === "kihou_person_in_rain") return Math.max(0, (unit.fogStats ?? 0) + cheer + kaika);
  return Math.max(0, unit.baseAtk + unit.atkMod + unit.tempAtk + unit.marks * MARK_ATK_BONUS + cheer + kaika);
}
function defOf(unit) {
  const cheer = unit.cheerDefBuff ?? 0;
  const kaika = unit.kaikaBonus ?? 0;
  if (unit.cardId === "kihou_person_in_rain") return Math.max(0, (unit.fogStats ?? 0) + cheer + kaika);
  return Math.max(0, unit.baseDef + unit.defMod + unit.tempDef + cheer + kaika);
}
function cheerCountersOf(state, player) {
  return state.players[player].programs.reduce((sum, c) => sum + (c?.cheerCounters ?? 0), 0);
}
function cheerTokensOf(state, player) {
  return unitsOf(state, player).reduce((sum, u) => sum + u.marks, 0) + cheerCountersOf(state, player);
}
function syncCheerBuffs(state) {
  for (const pi of [0, 1]) {
    const counters = cheerCountersOf(state, pi);
    for (const unit of unitsOf(state, pi)) {
      const mult = unit.cardId === "nagisa_moonlit_pool" ? 2 : 1;
      unit.cheerAtkBuff = counters * 100 * mult;
      unit.cheerDefBuff = counters * 100 * mult;
    }
  }
}
function hootExtraFor(state, unit, atkGain, defGain) {
  let atk = 0;
  let def = 0;
  for (const prog of state.players[unit.owner].programs) {
    if (!prog || prog.cardId !== "akane_hype_peak") continue;
    const step = prog.hypeStep ?? 500;
    if (atkGain > 0) atk += Math.floor(atkGain / step) * 200;
    if (defGain > 0) def += Math.floor(defGain / step) * 200;
  }
  return { atk, def };
}
function grantUnitStats(state, unit, atkGain, defGain, opts = {}) {
  const a = Math.max(0, atkGain);
  const d = Math.max(0, defGain);
  if (a === 0 && d === 0) return;
  const extra = hootExtraFor(state, unit, a, d);
  if (opts.temp) {
    unit.tempAtk += a + extra.atk;
    unit.tempDef += d + extra.def;
  } else {
    unit.atkMod += a + extra.atk;
    unit.defMod += d + extra.def;
  }
  if (extra.atk > 0 || extra.def > 0) {
    addLog(
      state,
      `\u8282\u76EE\u300C\u70ED\u8C03\u9AD8\u6F6E\u300D\uFF1A\u300C${unit.name}\u300D\u83B7\u5F97 +${a}/+${d}\uFF0C\u989D\u5916\u83B7\u5F97 +${extra.atk}/+${extra.def}\uFF08\u5F53\u524D ${atkOf(unit)}/${defOf(unit)}\uFF09`,
      "effect"
    );
  }
}
function refreshAkaneOpeningBonus(state) {
  for (const pi of [0, 1]) {
    const p = state.players[pi];
    const names = /* @__PURE__ */ new Set();
    for (const c of p.backstage) {
      const d = CARD_MAP[c.cardId];
      if (!d || d.type === "character") continue;
      names.add(d.name);
    }
    const bonus = names.size * 100;
    for (const unit of unitsOf(state, pi)) {
      if (unit.cardId === "akane_opening_curtain") unit.kaikaBonus = bonus;
    }
  }
}
function consumeCheerTokens(state, player, count, preferRelayUids = []) {
  const p = state.players[player];
  let need = count;
  let marksUsed = 0;
  let countersUsed = 0;
  const order = [...unitsOf(state, player)].sort((a, b) => {
    const pa = preferRelayUids.includes(a.uid) ? 0 : 1;
    const pb = preferRelayUids.includes(b.uid) ? 0 : 1;
    if (pa !== pb) return pa - pb;
    return b.marks - a.marks;
  });
  for (const u of order) {
    while (need > 0 && u.marks > 0) {
      u.marks -= 1;
      need -= 1;
      marksUsed += 1;
    }
  }
  const progs = p.programs.filter((c) => !!c && (c.cheerCounters ?? 0) > 0).sort((a, b) => (b.cheerCounters ?? 0) - (a.cheerCounters ?? 0));
  for (const c of progs) {
    while (need > 0 && (c.cheerCounters ?? 0) > 0) {
      c.cheerCounters = (c.cheerCounters ?? 0) - 1;
      need -= 1;
      countersUsed += 1;
    }
  }
  return { marks: marksUsed, counters: countersUsed };
}
function isResting(state, unit) {
  if (unit.cardId === "rinne_homecoming") return true;
  if (state.turnNumber < unit.disabledUntilTurn) return true;
  if (unit.enteredTurn === state.turnNumber && !unit.keywords.includes("haste")) return true;
  return false;
}
function countRestingAll(state) {
  return [...unitsOf(state, 0), ...unitsOf(state, 1)].filter((u) => isResting(state, u)).length;
}
function findUnit(state, uid) {
  for (const pi of [0, 1]) {
    const slots = state.players[pi].units;
    for (let s = 0; s < slots.length; s++) {
      const u = slots[s];
      if (u && u.uid === uid) return { unit: u, player: pi, slot: s };
    }
  }
  return null;
}
function findEmptySlot(player) {
  return player.units.findIndex((u) => u === null);
}
function getMulliganInfo(state) {
  if (state.phase !== "mulligan" || !state.mulligan) return null;
  const { step, sequence } = state.mulligan;
  if (step >= sequence.length) return null;
  const player = sequence[step];
  return {
    player,
    stepIndex: step,
    sequenceLength: sequence.length,
    isExtra: step === 2 && player === 1
  };
}
function addLog(state, text, tone = "system") {
  state.log.push({ id: state.nextLogId++, turn: state.turnNumber, text, tone });
  if (state.log.length > 160) state.log.splice(0, state.log.length - 160);
}
function checkDefeat(state) {
  for (const pi of [0, 1]) {
    if (state.players[pi].aura <= 0) {
      state.phase = "ended";
      state.winner = other(pi);
      state.pending = null;
      addLog(state, `\u300C${nameOf(state, pi)}\u300D\u6C14\u573A\u5F52\u96F6\u2014\u2014\u7184\u706F\uFF01`, "system");
      addLog(state, `\u300C${nameOf(state, other(pi))}\u300D\u83B7\u5F97\u80DC\u5229\uFF01`, "turn");
      return;
    }
  }
}
function damageHero(state, player, amount, label) {
  if (state.phase === "ended") return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = Math.max(0, before - amount);
  addLog(state, `${label}\uFF08\u6C14\u573A ${before} \u2192 ${p.aura}\uFF09`, "battle");
  checkDefeat(state);
}
function loseAura(state, player, amount, label) {
  if (state.phase === "ended") return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = Math.max(0, before - amount);
  addLog(state, `${label}\uFF1A\u5931\u53BB ${amount} \u70B9\u6C14\u573A\uFF08${before} \u2192 ${p.aura}\uFF09`, "effect");
  checkDefeat(state);
}
function healHero(state, player, amount, label) {
  if (state.phase === "ended") return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = Math.min(MAX_AURA, before + amount);
  addLog(state, `${label}\uFF1A\u6C14\u573A\u56DE\u590D ${Math.max(0, p.aura - before)} \u70B9\uFF08${before} \u2192 ${p.aura}\uFF09`, "effect");
}
function addAuraUncapped(state, player, amount, label) {
  if (state.phase === "ended" || amount <= 0) return;
  const p = state.players[player];
  const before = p.aura;
  p.aura = before + amount;
  addLog(state, `${label}\uFF1A\u6C14\u573A +${amount}\uFF08${before} \u2192 ${p.aura}\uFF0C\u53EF\u8D85\u8FC7\u4E0A\u9650\uFF09`, "effect");
}
function refreshFogStats(state) {
  const total = state.players[0].fog + state.players[1].fog;
  for (const pi of [0, 1]) {
    for (const unit of unitsOf(state, pi)) {
      if (unit.cardId === "kihou_person_in_rain") unit.fogStats = total * FOG_ATK_PER;
    }
  }
}
function addFog(state, target, count, label) {
  if (state.phase === "ended" || count <= 0) return;
  const p = state.players[target];
  p.fog += count;
  addLog(state, `${label}\uFF1A\u4E3A\u300C${nameOf(state, target)}\u300D\u6DFB\u52A0 ${count} \u5C42\u96FE\u6C14\u6307\u793A\u7269\uFF08\u5F53\u524D ${p.fog} \u5C42\uFF09`, "effect");
  refreshFogStats(state);
  if (p.fog >= FOG_WIN_THRESHOLD) {
    state.phase = "ended";
    state.winner = other(target);
    state.pending = null;
    addLog(
      state,
      `\u300C${nameOf(state, target)}\u300D\u7684\u96FE\u6C14\u6307\u793A\u7269\u8FBE\u5230 ${p.fog} \u5C42\uFF08\u2265 ${FOG_WIN_THRESHOLD}\uFF09\u2014\u2014\u300C${nameOf(state, other(target))}\u300D\u76F4\u63A5\u83B7\u5F97\u672C\u573A\u5BF9\u6218\u80DC\u5229\uFF01`,
      "turn"
    );
  }
}
function drawOne(state, player) {
  if (state.phase === "ended") return null;
  const p = state.players[player];
  if (p.deck.length === 0) {
    p.fatigue += 1;
    const dmg = p.fatigue * FATIGUE_STEP;
    addLog(state, `\u300C${nameOf(state, player)}\u300D\u66F2\u5E93\u5DF2\u7A7A\uFF0C\u53D7\u5230\u300C\u54D1\u706B\u300D${dmg} \u70B9\u4F24\u5BB3`, "effect");
    damageHero(state, player, dmg, `\u300C\u54D1\u706B\u300D${dmg} \u70B9\u6548\u679C\u4F24\u5BB3`);
    return null;
  }
  const card = p.deck.shift();
  if (p.hand.length >= HAND_LIMIT) {
    p.backstage.push(card);
    const nm = CARD_MAP[card.cardId]?.name ?? "\u5361\u724C";
    addLog(state, `\u300C${nameOf(state, player)}\u300D\u624B\u724C\u5DF2\u6EE1 ${HAND_LIMIT} \u5F20\uFF0C\u300C${nm}\u300D\u76F4\u63A5\u8FDB\u5165\u540E\u53F0`, "system");
  } else {
    p.hand.push(card);
  }
  return card;
}
function resolveSwiftThunderDraw(state, owner, label) {
  if (state.phase === "ended") return;
  const card = drawOne(state, owner);
  if (!card || isEnded(state)) return;
  const def = CARD_MAP[card.cardId];
  if (!def || def.type !== "character") return;
  const baseKeywords = def.keywords ?? [];
  const granted = [];
  let auraGain = 0;
  for (const kw of ["flash", "haste"]) {
    if (baseKeywords.includes(kw)) {
      auraGain += 200;
    } else if (!(card.grantKeywords ?? []).includes(kw)) {
      card.grantKeywords = [...card.grantKeywords ?? [], kw];
      granted.push(kw === "flash" ? "\u5FEB\u95EA" : "\u901F\u6F14");
    }
  }
  const parts = [];
  if (granted.length > 0) parts.push(`\u4F7F\u5176\u4E0B\u6B21\u767B\u573A\u540E\u83B7\u5F97${granted.join("\u4E0E")}`);
  if (auraGain > 0) parts.push(`\u539F\u672C\u5DF2\u6709\u5BF9\u5E94\u5173\u952E\u8BCD\uFF0C\u6539\u4E3A\u6C14\u573A +${auraGain}`);
  addLog(state, `${label}\uFF1A\u62BD\u5230\u89D2\u8272\u5361\u300C${def.name}\u300D${parts.length > 0 ? `\uFF0C${parts.join("\uFF1B")}` : ""}`, "effect");
  if (auraGain > 0) addAuraUncapped(state, owner, auraGain, label);
}
function drawCards(state, player, count) {
  for (let i = 0; i < count; i++) {
    if (state.phase === "ended") return;
    drawOne(state, player);
  }
}
function addCardToHand(state, player, card) {
  const p = state.players[player];
  if (p.hand.length >= HAND_LIMIT) {
    p.backstage.push(card);
    const nm = CARD_MAP[card.cardId]?.name ?? "\u5361\u724C";
    addLog(state, `\u300C${nameOf(state, player)}\u300D\u624B\u724C\u5DF2\u6EE1 ${HAND_LIMIT} \u5F20\uFF0C\u300C${nm}\u300D\u76F4\u63A5\u8FDB\u5165\u540E\u53F0`, "system");
  } else {
    p.hand.push(card);
  }
}
function makeUnitFromDef(cardId, owner, uid, overrides = {}) {
  const def = CARD_MAP[cardId];
  if (!def) throw new Error(`\u672A\u77E5\u5361\u724C\uFF1A${cardId}`);
  const base = {
    uid,
    cardId,
    name: def.name,
    color: def.color,
    isToken: false,
    owner,
    baseAtk: def.atk ?? 0,
    baseDef: def.def ?? 0,
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position: "attack",
    enteredTurn: 0,
    fixedPosition: false,
    keywords: [...def.keywords ?? []],
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: def.text,
    icon: def.icon,
    rarity: def.rarity,
    isKey: !!def.key
  };
  return { ...base, ...overrides };
}
function summonToken(state, owner, tokenId, opts = {}) {
  if (state.phase === "ended") return null;
  const p = state.players[owner];
  const slot = opts.slot !== void 0 ? opts.slot : findEmptySlot(p);
  if (slot < 0 || slot >= FIELD_UNIT_SLOTS || p.units[slot]) return null;
  const token = TOKENS[tokenId];
  const atk = opts.atk ?? token.atk;
  const def = opts.def ?? token.def;
  const unit = {
    uid: `t${state.nextUid++}`,
    cardId: token.id,
    name: opts.name ?? token.name,
    color: token.color,
    isToken: true,
    owner,
    baseAtk: atk,
    baseDef: def,
    atkMod: 0,
    defMod: 0,
    tempAtk: 0,
    tempDef: 0,
    marks: 0,
    position: "defense",
    enteredTurn: state.turnNumber,
    fixedPosition: true,
    keywords: [...opts.keywords ?? token.keywords],
    attacksUsed: 0,
    extraAttacks: 0,
    disabledUntilTurn: 0,
    positionChanged: false,
    text: opts.text ?? token.text,
    icon: token.icon
  };
  p.units[slot] = unit;
  addLog(
    state,
    `\u300C${nameOf(state, owner)}\u300D\u7279\u6B8A\u767B\u573A\uFF1A${unit.name}\uFF08${atk}/${def}\uFF0C\u5B88\u5907\u8868\u793A${unit.keywords.includes("spotlight") ? "\uFF0C\u805A\u5149" : ""}${unit.keywords.includes("flash") ? "\uFF0C\u5FEB\u95EA" : ""}\uFF09`,
    "effect"
  );
  if (opts.triggerField !== false) triggerFieldOnDefenseEnter(state, owner);
  return unit;
}
function triggerFieldOnDefenseEnter(state, owner) {
  if (state.phase === "ended") return;
  const p = state.players[owner];
  if (p.field?.cardId !== "white_daylight_theater") return;
  if (p.fieldUsedThisTurn) return;
  p.fieldUsedThisTurn = true;
  addLog(state, `\u573A\u5730\u300C\u6674\u663C\u5267\u573A\u300D\uFF1A\u89D2\u8272\u4EE5\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
  drawOne(state, owner);
}
function triggerFieldOnMarkTwo(state, owner) {
  if (state.phase === "ended") return;
  const p = state.players[owner];
  if (p.field?.cardId !== "akari_heart_stage") return;
  if (p.fieldUsedThisTurn) return;
  p.fieldUsedThisTurn = true;
  addLog(state, `\u573A\u5730\u300C\u706F\xB7\u5FC3\u8DF3\u821E\u53F0\u300D\uFF1A\u559D\u5F69\u6807\u8BB0\u8FBE\u5230 2 \u679A\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
  drawOne(state, owner);
}
function addMarkToUnit(state, player, unit, count = 1) {
  const cap = maxMarksOf(unit.cardId);
  const before = unit.marks;
  unit.marks = Math.min(cap, before + count);
  const added = unit.marks - before;
  if (added > 0) {
    if (unit.cardId === "nagisa_moonlit_pool") {
      grantUnitStats(state, unit, 100 * added, 100 * added);
    }
    const extra = hootExtraFor(state, unit, added * MARK_ATK_BONUS, 0);
    if (extra.atk > 0) {
      unit.atkMod += extra.atk;
      addLog(
        state,
        `\u8282\u76EE\u300C\u70ED\u8C03\u9AD8\u6F6E\u300D\uFF1A\u300C${unit.name}\u300D\u83B7\u5F97\u559D\u5F69\u6807\u8BB0\u7684 +${added * MARK_ATK_BONUS} \u821E\u53F0\u80FD\u529B\uFF0C\u989D\u5916 +${extra.atk}`,
        "effect"
      );
    }
    if (before < 2 && unit.marks >= 2) {
      triggerFieldOnMarkTwo(state, player);
    }
  }
  return added;
}
function openCookChoice(state, player, unitUid, remaining) {
  const loc = findUnit(state, unitUid);
  const canMark = !!loc && loc.player === player && loc.unit.marks < maxMarksOf(loc.unit.cardId);
  if (!canMark) {
    applyCookChoice(state, player, unitUid, "heal", remaining - 1);
    return;
  }
  state.pending = {
    kind: "select_cook_mode",
    player,
    prompt: `\u53A8\u5A18-\u548C\u6CC9\u6E1A\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\uFF08\u8FD8\u53EF\u9009\u62E9 ${remaining} \u6B21\uFF09`,
    candidates: ["mark", "heal"],
    meta: { sourceUid: unitUid, remaining, sourceName: "\u53A8\u5A18-\u548C\u6CC9\u6E1A" }
  };
}
function applyCookChoice(state, player, unitUid, choice, remainingAfter) {
  const loc = findUnit(state, unitUid);
  if (choice === "mark" && loc && loc.player === player) {
    const unit = loc.unit;
    const added = addMarkToUnit(state, player, unit, 1);
    addLog(
      state,
      added > 0 ? `\u300C\u53A8\u5A18-\u548C\u6CC9\u6E1A\u300D\uFF1A\u4E3A\u81EA\u8EAB\u6DFB\u52A0 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08${unit.marks}/${maxMarksOf(unit.cardId)}\uFF09` : `\u300C\u53A8\u5A18-\u548C\u6CC9\u6E1A\u300D\uFF1A\u81EA\u8EAB\u559D\u5F69\u6807\u8BB0\u5DF2\u8FBE\u4E0A\u9650`,
      "effect"
    );
  } else {
    addAuraUncapped(state, player, 800, "\u300C\u53A8\u5A18-\u548C\u6CC9\u6E1A\u300D");
  }
  if (remainingAfter > 0) openCookChoice(state, player, unitUid, remainingAfter);
}
function retireUnitFromField(state, loc, label) {
  const p = state.players[loc.player];
  const unit = loc.unit;
  p.units[loc.slot] = null;
  if (unit.isToken) {
    addLog(state, `${label}\uFF1A\u300C${unit.name}\u300DToken \u9000\u573A\u6D88\u5931`, "system");
  } else {
    p.backstage.push({ uid: unit.uid, cardId: unit.cardId, owner: loc.player });
    addLog(state, `${label}\uFF1A\u300C${unit.name}\u300D\u9000\u573A\uFF08\u9001\u5165\u540E\u53F0\uFF0C\u975E\u7834\u574F\uFF09`, "system");
  }
}
function applyBirdFishChoice(state, player, choice, remainingAfter) {
  if (choice === "reduce") {
    loseAura(state, other(player), 300, "\u300C\u98DE\u9E1F\u4E0E\u6E38\u9C7C\u300D");
  } else {
    addAuraUncapped(state, player, 300, "\u300C\u98DE\u9E1F\u4E0E\u6E38\u9C7C\u300D");
  }
  if (isEnded(state)) {
    state.pending = null;
    return;
  }
  if (remainingAfter > 0) {
    state.pending = {
      kind: "select_bird_fish_mode",
      player,
      prompt: `\u98DE\u9E1F\u4E0E\u6E38\u9C7C\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\uFF08\u8FD8\u53EF\u9009\u62E9 ${remainingAfter} \u6B21\uFF09`,
      candidates: ["reduce", "gain"],
      meta: { remaining: remainingAfter, sourceName: "\u98DE\u9E1F\u4E0E\u6E38\u9C7C" }
    };
  } else {
    state.pending = null;
  }
}
function shoppingCandidates(state, player, exclude = []) {
  const out = ["heal", "draw"].filter((c) => !exclude.includes(c));
  if (findEmptySlot(state.players[player]) >= 0 && !exclude.includes("token")) out.push("token");
  return out;
}
function applyShoppingEffect(state, player, choice) {
  if (isEnded(state)) return;
  if (choice === "heal") {
    addAuraUncapped(state, player, 500, "\u300C\u5546\u5E97\u8857\u91C7\u8D2D\u300D");
  } else if (choice === "draw") {
    addLog(state, "\u300C\u5546\u5E97\u8857\u91C7\u8D2D\u300D\uFF1A\u62BD 1 \u5F20\u724C", "effect");
    drawOne(state, player);
  } else if (choice === "token") {
    const token = summonToken(state, player, "token_sub", {
      atk: 500,
      def: 500,
      name: "\u66FF\u8EAB",
      text: "\u300C\u5546\u5E97\u8857\u91C7\u8D2D\u300D\u521B\u5EFA\u7684 500/500 \u66FF\u8EAB Token\uFF1A\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u65E0\u6548\u679C\u3002"
    });
    if (token) addLog(state, "\u300C\u5546\u5E97\u8857\u91C7\u8D2D\u300D\uFF1A\u4EE5\u5B88\u5907\u8868\u793A\u521B\u5EFA 1 \u4E2A 500/500 \u7684\u66FF\u8EAB Token", "effect");
    else addLog(state, "\u300C\u5546\u5E97\u8857\u91C7\u8D2D\u300D\uFF1A\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u521B\u5EFA\u66FF\u8EAB Token", "system");
  }
}
function resolveShoppingChoice(state, player, choice, candidates, remainingAfter) {
  applyShoppingEffect(state, player, choice);
  if (isEnded(state)) {
    state.pending = null;
    return;
  }
  const next = candidates.filter((c) => c !== choice);
  if (remainingAfter <= 0) {
    state.pending = null;
    return;
  }
  if (next.length <= remainingAfter) {
    for (const c of next) {
      applyShoppingEffect(state, player, c);
      if (isEnded(state)) break;
    }
    state.pending = null;
    return;
  }
  state.pending = {
    kind: "select_shopping_mode",
    player,
    prompt: `\u5546\u5E97\u8857\u91C7\u8D2D\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\uFF08\u8FD8\u53EF\u9009\u62E9 ${remainingAfter} \u9879\uFF09`,
    candidates: next,
    meta: { remaining: remainingAfter, sourceName: "\u5546\u5E97\u8857\u91C7\u8D2D" }
  };
}
function ionizeBackstageCandidates(state, player) {
  const p = state.players[player];
  return p.backstage.filter((c) => {
    const d = CARD_MAP[c.cardId];
    return !!d && d.type === "character" && UNSETTLED_WEATHER_MEMBERS.some((n) => d.name.replace(/\s+/g, "").includes(n));
  }).map((c) => c.uid);
}
function openIonizeChoice(state, player, sourceUid, remaining) {
  if (isEnded(state) || remaining <= 0) {
    state.pending = null;
    return;
  }
  const candidates = ["draw", "counter", "reduce"];
  if (ionizeBackstageCandidates(state, player).length > 0) candidates.push("char");
  state.pending = {
    kind: "select_ionize_mode",
    player,
    prompt: `\u6D0B\u6D41\u7535\u79BB\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\uFF08\u8FD8\u53EF\u9009\u62E9 ${remaining} \u6B21\uFF09`,
    candidates,
    meta: { remaining, sourceUid, sourceName: "\u6D0B\u6D41\u7535\u79BB" }
  };
}
function openPickTop2(state, player, prompt, sourceLabel) {
  const p = state.players[player];
  if (p.deck.length >= 2) {
    const top = p.deck.splice(0, 2);
    state.pending = {
      kind: "pick_top2",
      player,
      prompt,
      candidates: top.map((c) => c.uid),
      meta: { topCards: top, sourceName: sourceLabel }
    };
  } else if (p.deck.length === 1) {
    const card = p.deck.shift();
    addCardToHand(state, player, card);
    addLog(state, `${sourceLabel}\uFF1A\u5C06\u724C\u5E93\u9876\u6700\u540E 1 \u5F20\u52A0\u5165\u624B\u724C`, "effect");
  }
}
function triggerFieldOnAttack(state, owner) {
  if (state.phase === "ended") return;
  const p = state.players[owner];
  if (p.field?.cardId !== "yellow_flash_live") return;
  if (p.fieldUsedThisTurn) return;
  p.fieldUsedThisTurn = true;
  addLog(state, `\u573A\u5730\u300C\u5FEB\u95EA Live\u300D\uFF1A\u672C\u56DE\u5408\u9996\u6B21\u653B\u51FB\u5BA3\u8A00\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
  drawOne(state, owner);
}
function createGame(heroIds, seed = 20261216, deckLists) {
  const state = {
    seed,
    rngState: seed >>> 0,
    phase: "mulligan",
    turnNumber: 0,
    active: 0,
    players: [emptyPlayer(heroIds[0]), emptyPlayer(heroIds[1])],
    pending: null,
    mulligan: { step: 0, sequence: [0, 1, 1] },
    winner: null,
    log: [],
    nextUid: 1,
    nextLogId: 1
  };
  for (const pi of [0, 1]) {
    const hero = HERO_MAP[heroIds[pi]];
    if (!hero) throw new Error(`\u672A\u77E5\u82F1\u96C4\uFF1A${heroIds[pi]}`);
    const p = state.players[pi];
    p.heroId = hero.id;
    const custom = deckLists?.[pi];
    let ids;
    if (custom) {
      const check = validateDeck(hero.id, custom);
      if (!check.ok) throw new Error(`\u5361\u7EC4\u4E0D\u5408\u6CD5\uFF1A${check.errors[0]}`);
      ids = [...custom];
    } else {
      ids = buildDemoDeck(hero.id);
    }
    p.deck = ids.map((cardId) => ({ uid: `c${state.nextUid++}`, cardId, owner: pi }));
    shuffle(state, p.deck);
  }
  for (let i = 0; i < 4; i++) {
    state.players[0].hand.push(state.players[0].deck.shift());
  }
  for (let i = 0; i < 5; i++) {
    state.players[1].hand.push(state.players[1].deck.shift());
  }
  addLog(
    state,
    `\u5171\u6F14\u5F00\u59CB\uFF01\u5148\u624B\u300C${heroOf(state, 0).name}\u300D\uFF08\u8D77\u624B 4 \u5F20\uFF09 vs \u540E\u624B\u300C${heroOf(state, 1).name}\u300D\uFF08\u8D77\u624B 5 \u5F20\uFF09`,
    "turn"
  );
  addLog(state, `\u5F00\u5C40\u8C03\u5EA6\uFF1A\u53CC\u65B9\u5404 1 \u6B21\uFF0C\u4E4B\u540E\u540E\u624B\u989D\u5916\u518D 1 \u6B21\u3002`, "system");
  return state;
}
function emptyPlayer(heroId) {
  return {
    heroId,
    aura: MAX_AURA,
    fog: 0,
    deck: [],
    hand: [],
    backstage: [],
    banished: [],
    units: Array(FIELD_UNIT_SLOTS).fill(null),
    programs: Array(PROGRAM_SLOTS).fill(null),
    field: null,
    normalSummonUsed: false,
    extraSummonsLeft: 0,
    extraSummonsUsed: 0,
    heroSkillUsed: false,
    fieldUsedThisTurn: false,
    fatigue: 0
  };
}
function beginTurn(state, player, first) {
  state.active = player;
  state.turnNumber += 1;
  const p = state.players[player];
  p.normalSummonUsed = false;
  p.extraSummonsLeft = 0;
  p.extraSummonsUsed = 0;
  p.instantCopyQueue = [];
  p.spellsCastThisTurn = 0;
  p.cardsPlayedThisTurn = 0;
  p.instantIdsThisTurn = [];
  p.relaysThisTurn = 0;
  p.heroSkillUsed = false;
  p.fieldUsedThisTurn = false;
  for (const pi of [0, 1]) {
    for (const unit of unitsOf(state, pi)) {
      unit.attacksUsed = 0;
      unit.extraAttacks = 0;
      unit.positionChanged = false;
      unit.tempAtk = 0;
      unit.tempDef = 0;
      if (unit.tempKeywords && unit.tempKeywords.length > 0) {
        const tmp = unit.tempKeywords;
        unit.keywords = unit.keywords.filter((k) => !tmp.includes(k));
        unit.tempKeywords = void 0;
      }
    }
  }
  addLog(
    state,
    `\u2500\u2500 \u7B2C ${state.turnNumber} \u56DE\u5408 \xB7 ${PLAYER_LABEL[player]}\u300C${nameOf(state, player)}\u300D\u7684\u56DE\u5408 \u2500\u2500`,
    "turn"
  );
  if (!first) drawOne(state, player);
  if (isEnded(state)) return;
  triggerTurnStart(state, player);
}
function triggerTurnStart(state, player) {
  const p = state.players[player];
  const timed = [];
  for (const program of p.programs) {
    if (program && program.duration !== void 0) timed.push({ card: program, zone: "program" });
  }
  if (p.field && p.field.duration !== void 0) timed.push({ card: p.field, zone: "field" });
  for (const item of timed) {
    item.card.duration = Math.max(0, (item.card.duration ?? 0) - 1);
    const nm = CARD_MAP[item.card.cardId]?.name ?? (item.zone === "program" ? "\u8282\u76EE" : "\u573A\u5730");
    addLog(state, `\u300C${nm}\u300D\u7684\u6301\u7EED\u8BA1\u6570\u51CF\u4E3A ${item.card.duration}`, "system");
  }
  triggerTideCounters(state, player);
  for (const program of p.programs) {
    if (!program || isEnded(state)) break;
    if (program.cardId !== "neutral_rain_studio") continue;
    addLog(state, `\u8282\u76EE\u300C\u96E8\u58F0\u5F55\u97F3\u68DA\u300D\uFF1A\u4F60\u7684\u56DE\u5408\u5F00\u59CB\u65F6\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
    drawOne(state, player);
    if (isEnded(state)) break;
    healHero(state, player, 300, "\u8282\u76EE\u300C\u96E8\u58F0\u5F55\u97F3\u68DA\u300D");
  }
  for (const fieldOwner of [0, 1]) {
    if (isEnded(state)) break;
    if (state.players[fieldOwner].field?.cardId !== "neutral_weekend_street") continue;
    if (state.players[player].hand.length < 3) {
      addLog(state, "\u573A\u5730\u300C\u5468\u672B\u5546\u5E97\u8857\u300D\uFF1A\u5F53\u524D\u56DE\u5408\u73A9\u5BB6\u624B\u724C\u5C11\u4E8E 3 \u5F20\uFF0C\u8857\u89D2\u8865\u7ED9\u989D\u5916\u62BD 1 \u5F20\u724C", "effect");
      drawOne(state, player);
    }
  }
  const grief = p.griefCount ?? 0;
  if (grief > 0 && !isEnded(state)) {
    loseAura(state, player, 500 * grief, "\u300C\u5E86\u8D3A\u4E0E\u6170\u85C9\u300D");
  }
}
function destroyExpiredDurations(state, player) {
  if (isEnded(state)) return;
  const p = state.players[player];
  for (let i = 0; i < p.programs.length; i += 1) {
    const program = p.programs[i];
    if (!program || program.duration === void 0 || program.duration > 0) continue;
    p.programs[i] = null;
    p.backstage.push(program);
    const nm = CARD_MAP[program.cardId]?.name ?? "\u8282\u76EE";
    addLog(state, `\u8282\u76EE\u300C${nm}\u300D\u7684\u6301\u7EED\u8BA1\u6570\u5F52\u96F6\uFF0C\u7834\u574F\u5E76\u8FDB\u5165\u540E\u53F0`, "system");
  }
  if (p.field && p.field.duration !== void 0 && p.field.duration <= 0) {
    const field = p.field;
    p.field = null;
    p.backstage.push(field);
    const nm = CARD_MAP[field.cardId]?.name ?? "\u573A\u5730";
    addLog(state, `\u573A\u5730\u300C${nm}\u300D\u7684\u6301\u7EED\u8BA1\u6570\u5F52\u96F6\uFF0C\u7834\u574F\u5E76\u8FDB\u5165\u540E\u53F0`, "system");
  }
}
function handleMulligan(state, action) {
  if (state.phase !== "mulligan" || !state.mulligan) return "\u5F53\u524D\u4E0D\u5728\u5F00\u5C40\u8C03\u5EA6\u9636\u6BB5";
  const info = getMulliganInfo(state);
  if (!info) return "\u5F53\u524D\u4E0D\u5728\u5F00\u5C40\u8C03\u5EA6\u9636\u6BB5";
  const player = info.player;
  const p = state.players[player];
  const chosen = action.cardUids;
  const unique = Array.from(new Set(chosen));
  if (unique.length !== chosen.length) return "\u8C03\u5EA6\u9009\u62E9\u4E2D\u5B58\u5728\u91CD\u590D\u5361\u724C";
  const handIds = new Set(p.hand.map((c) => c.uid));
  for (const uid of unique) {
    if (!handIds.has(uid)) return "\u9009\u62E9\u7684\u624B\u724C\u65E0\u6548";
  }
  if (unique.length > 0) {
    const chosenSet = new Set(unique);
    const returned = p.hand.filter((c) => chosenSet.has(c.uid));
    p.hand = p.hand.filter((c) => !chosenSet.has(c.uid));
    p.deck.push(...returned);
    shuffle(state, p.deck);
    for (let i = 0; i < returned.length; i++) drawOne(state, player);
    addLog(
      state,
      `${PLAYER_LABEL[player]}\u300C${nameOf(state, player)}\u300D\u8FDB\u884C\u5F00\u5C40\u8C03\u5EA6\uFF08\u6362\u56DE ${returned.length} \u5F20\uFF09`,
      "system"
    );
  }
  state.mulligan.step += 1;
  if (state.mulligan.step >= state.mulligan.sequence.length) {
    state.mulligan = null;
    state.phase = "playing";
    state.active = 0;
    beginTurn(state, 0, true);
  }
  return null;
}
function baseActionError(state) {
  if (state.phase === "ended") return "\u5BF9\u5C40\u5DF2\u7ECF\u7ED3\u675F";
  if (state.phase === "mulligan") return "\u8BF7\u5148\u5B8C\u6210\u5F00\u5C40\u8C03\u5EA6";
  if (state.phase !== "playing") return "\u5F53\u524D\u65E0\u6CD5\u884C\u52A8";
  if (state.pending) return "\u8BF7\u5148\u5B8C\u6210\u5F53\u524D\u6548\u679C\u7684\u9009\u62E9";
  return null;
}
function getSummonError(state, handUid, slot, position, relayUids = [], relayCheerSubs = 0) {
  const base = baseActionError(state);
  if (base) return base;
  const p = state.players[state.active];
  const card = p.hand.find((c) => c.uid === handUid);
  if (!card) return "\u624B\u724C\u4E2D\u6CA1\u6709\u8FD9\u5F20\u5361";
  const def = CARD_MAP[card.cardId];
  if (!def || def.type !== "character") return "\u53EA\u80FD\u5E38\u89C4\u767B\u573A\u89D2\u8272\u5361";
  if (p.normalSummonUsed && (p.extraSummonsLeft ?? 0) <= 0) return "\u672C\u56DE\u5408\u7684\u5E38\u89C4\u767B\u573A\uFF081 \u6B21\uFF09\u5DF2\u7ECF\u7528\u8FC7\u4E86";
  if (position !== "attack" && position !== "defense") return "\u8BF7\u9009\u62E9\u8868\u793A\u5F62\u5F0F";
  const relay = def.relay ?? 0;
  if (!Number.isInteger(relayCheerSubs) || relayCheerSubs < 0) return "\u65E0\u6548\u7684\u559D\u5F69\u7D20\u6750\u6570\u91CF";
  if (relayCheerSubs > 0 && !def.relayCheerSubstitute) return "\u8FD9\u5F20\u5361\u4E0D\u80FD\u7528\u559D\u5F69\u6807\u8BB0\u6216\u559D\u5F69\u6307\u793A\u7269\u4EE3\u66FF\u4EA4\u63A5";
  if (relayCheerSubs > relay) return `\u6700\u591A\u53EA\u80FD\u7528\u559D\u5F69\u7D20\u6750\u4EE3\u66FF ${relay} \u4EFD\u4EA4\u63A5\u7D20\u6750`;
  const uniqueRelay = Array.from(new Set(relayUids));
  if (uniqueRelay.length !== relayUids.length) return "\u4EA4\u63A5\u5BF9\u8C61\u4E0D\u80FD\u91CD\u590D";
  if (relayUids.length + relayCheerSubs !== relay) {
    if (def.relayCheerSubstitute && relay > 0) {
      return `\u300C${def.name}\u300D\u9700\u8981\u5408\u8BA1 ${relay} \u4EFD\u4EA4\u63A5\u7D20\u6750\uFF08\u89D2\u8272 + \u559D\u5F69\u7D20\u6750\uFF09\uFF0C\u5F53\u524D ${relayUids.length + relayCheerSubs} \u4EFD`;
    }
    return relay === 0 ? "\u8FD9\u5F20\u5361\u4E0D\u9700\u8981\u4EA4\u63A5" : `\u8FD9\u5F20\u5361\u9700\u8981\u4EA4\u63A5 ${relay} \u540D\u89D2\u8272`;
  }
  for (const uid of relayUids) {
    const loc = findUnit(state, uid);
    if (!loc || loc.player !== state.active) return "\u4EA4\u63A5\u5BF9\u8C61\u5FC5\u987B\u662F\u81EA\u5DF1\u7684\u573A\u4E0A\u89D2\u8272";
  }
  if (relayCheerSubs > 0) {
    const need = relayCheerSubs * 2;
    const tokens = cheerTokensOf(state, state.active);
    if (tokens < need) {
      return `\u559D\u5F69\u6807\u8BB0\u4E0E\u559D\u5F69\u6307\u793A\u7269\u4E0D\u8DB3\uFF08\u6BCF\u4EFD\u4EA4\u63A5\u7D20\u6750\u9700\u8981 2 \u679A\uFF0C\u5F53\u524D ${tokens} \u679A\uFF09`;
    }
  }
  if (!Number.isInteger(slot) || slot < 0 || slot >= FIELD_UNIT_SLOTS) return "\u65E0\u6548\u7684\u89D2\u8272\u4F4D";
  const slotUnit = p.units[slot];
  if (slotUnit && !uniqueRelay.includes(slotUnit.uid)) {
    return "\u76EE\u6807\u89D2\u8272\u4F4D\u5DF2\u88AB\u5360\u7528\uFF08\u53EF\u5C06\u5176\u9009\u4E3A\u4EA4\u63A5\u5BF9\u8C61\uFF0C\u6216\u9009\u62E9\u7A7A\u4F4D\uFF09";
  }
  return null;
}
function getChangePositionError(state, unitUid) {
  const base = baseActionError(state);
  if (base) return base;
  const loc = findUnit(state, unitUid);
  if (!loc) return "\u627E\u4E0D\u5230\u8BE5\u89D2\u8272";
  if (loc.player !== state.active) return "\u53EA\u80FD\u5207\u6362\u81EA\u5DF1\u89D2\u8272\u7684\u8868\u793A\u5F62\u5F0F";
  const unit = loc.unit;
  if (unit.fixedPosition) return "\u884D\u751F\u89D2\u8272\u4E0D\u80FD\u5207\u6362\u8868\u793A\u5F62\u5F0F";
  if (isResting(state, unit)) return `\u300C${unit.name}\u300D\u5904\u4E8E\u4F11\u6B62\uFF0C\u4E0D\u80FD\u5207\u6362\u8868\u793A\u5F62\u5F0F`;
  if (unit.attacksUsed > 0) return `\u300C${unit.name}\u300D\u672C\u56DE\u5408\u5DF2\u653B\u51FB\u8FC7\uFF0C\u4E0D\u80FD\u5207\u6362\u8868\u793A\u5F62\u5F0F`;
  if (unit.positionChanged) return `\u300C${unit.name}\u300D\u672C\u56DE\u5408\u5DF2\u7ECF\u5207\u6362\u8FC7\u8868\u793A\u5F62\u5F0F`;
  return null;
}
function getAttackerError(state, unitUid) {
  const base = baseActionError(state);
  if (base) return base;
  const loc = findUnit(state, unitUid);
  if (!loc) return "\u627E\u4E0D\u5230\u8BE5\u89D2\u8272";
  if (loc.player !== state.active) return "\u53EA\u80FD\u7528\u81EA\u5DF1\u7684\u89D2\u8272\u653B\u51FB";
  const unit = loc.unit;
  if (unit.position !== "attack") return `\u300C${unit.name}\u300D\u662F\u5B88\u5907\u8868\u793A\uFF0C\u4E0D\u80FD\u653B\u51FB`;
  if (isResting(state, unit)) return `\u300C${unit.name}\u300D\u5904\u4E8E\u4F11\u6B62\uFF0C\u4E0D\u80FD\u653B\u51FB`;
  if (unit.attacksUsed >= 1 + unit.extraAttacks) return `\u300C${unit.name}\u300D\u672C\u56DE\u5408\u5DF2\u6CA1\u6709\u53EF\u653B\u51FB\u6B21\u6570`;
  return null;
}
function getAttackTargetError(state, attackerUid, targetUid, targetHero) {
  const foe = other(state.active);
  const enemies = unitsOf(state, foe);
  const spots = enemies.filter((u) => u.keywords.includes("spotlight"));
  if (targetHero) {
    const attacker = findUnit(state, attackerUid)?.unit;
    if (attacker && attacker.keywords.includes("haste") && attacker.enteredTurn === state.turnNumber) {
      return `\u300C${attacker.name}\u300D\u5728\u767B\u573A\u56DE\u5408\u53EA\u80FD\u653B\u51FB\u5355\u4F4D\u6216\u5207\u6362\u8868\u793A\uFF0C\u4E0D\u80FD\u76F4\u63A5\u653B\u51FB\u82F1\u96C4`;
    }
    if (spots.length > 0) return "\u5BF9\u624B\u573A\u4E0A\u6709\u805A\u5149\u89D2\u8272\uFF0C\u4E0D\u80FD\u76F4\u63A5\u653B\u51FB\u82F1\u96C4";
    return null;
  }
  if (!targetUid) return "\u8BF7\u9009\u62E9\u653B\u51FB\u76EE\u6807";
  const loc = findUnit(state, targetUid);
  if (!loc || loc.player !== foe) return "\u76EE\u6807\u5FC5\u987B\u662F\u654C\u65B9\u89D2\u8272";
  if (spots.length > 0 && !loc.unit.keywords.includes("spotlight")) {
    return "\u6709\u805A\u5149\u89D2\u8272\u65F6\u53EA\u80FD\u653B\u51FB\u805A\u5149\u89D2\u8272";
  }
  return null;
}
function instantUsable(state, player, cardId) {
  const p = state.players[player];
  const friendly = unitsOf(state, player);
  const enemies = unitsOf(state, other(player));
  switch (cardId) {
    case "red_cute_declaration":
      return friendly.some((u) => u.marks < maxMarksOf(u.cardId)) ? null : "\u6CA1\u6709\u53EF\u4EE5\u653E\u7F6E\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272";
    case "red_full_cheer":
      return null;
    case "yellow_stick_sea":
      return findEmptySlot(p) >= 0 ? null : "\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u53EC\u5524\u8367\u5149\u68D2";
    case "yellow_rhythm":
      return friendly.length > 0 ? null : "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
    case "blue_gaze":
      return enemies.length > 0 ? null : "\u5BF9\u624B\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    case "blue_silence_requiem":
      return enemies.some((u) => u.position === "defense") ? null : "\u5BF9\u624B\u6CA1\u6709\u5B88\u5907\u8868\u793A\u7684\u89D2\u8272";
    case "purple_secret_deal":
      return p.aura > 1e3 ? null : "\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E 1000 \u70B9\u624D\u80FD\u652F\u4ED8\uFF09";
    case "purple_twin_stand_in":
      if (friendly.length === 0) return "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
      return findEmptySlot(p) >= 0 ? null : "\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u53EC\u5524\u66FF\u8EAB";
    case "purple_encore_song":
      return p.backstage.some((c) => CARD_MAP[c.cardId]?.type === "character") ? null : "\u540E\u53F0\u6CA1\u6709\u89D2\u8272\u5361";
    case "white_universal_cheer":
      return friendly.length > 0 ? null : "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
    case "white_stage_support":
    case "white_rehearsal":
      return null;
    case "white_temp_sub":
      return findEmptySlot(p) >= 0 ? null : "\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u53EC\u5524\u66FF\u8865";
    case "white_encore_call":
      return friendly.length > 0 ? null : "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
    // ── M2 新卡 ──
    case "white_double_rehearsal":
      return null;
    case "white_stage_rig":
      return friendly.length > 0 ? null : "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
    case "red_heartbeat":
      return null;
    case "akari_sweet_encore":
      return friendly.some((u) => u.marks >= 2) ? null : "\u6CA1\u6709\u5E26 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272";
    case "yellow_encore_beat":
    case "ritsu_double_encore":
    case "purple_curtain_swap":
      return friendly.length > 0 ? null : "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
    case "ritsu_wave":
      return findEmptySlot(p) >= 0 ? null : "\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u53EC\u5524\u8367\u5149\u68D2";
    case "blue_cool_judgment":
      return enemies.some((u) => u.position === "attack") ? null : "\u5BF9\u624B\u6CA1\u6709\u653B\u51FB\u8868\u793A\u7684\u89D2\u8272";
    case "mio_cool_encore":
    case "yoru_curtain_call":
      return enemies.some((u) => u.position === "defense") ? null : "\u5BF9\u624B\u6CA1\u6709\u5B88\u5907\u8868\u793A\u7684\u89D2\u8272";
    case "yoru_secret_script":
      if (p.aura <= 500) return "\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E 500 \u70B9\u624D\u80FD\u652F\u4ED8\uFF09";
      return p.backstage.some((c) => CARD_MAP[c.cardId]?.type !== "character") ? null : "\u540E\u53F0\u6CA1\u6709\u6CD5\u672F\u5361";
    case "kihou_quiet_night":
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.color === "purple" && d.type === "character";
      }) ? null : "\u5361\u7EC4\u4E2D\u6CA1\u6709\u7D2B\u8272\u89D2\u8272\u5361";
    case "kihou_fading_curtain":
      return friendly.length > 0 ? null : "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
    case "kihou_light_fog":
      if (friendly.length === 0) return "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
      return enemies.length > 0 ? null : "\u5BF9\u624B\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    case "kihou_like_smoke":
      return null;
    case "rinne_electro_beat":
      return null;
    case "rinne_no_homework":
      return friendly.length + enemies.length > 0 ? null : "\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    case "neutral_wake_up":
      return friendly.some(
        (u) => !isResting(state, u) && p.deck.some((c) => {
          const d = CARD_MAP[c.cardId];
          return !!d && d.type === "character" && d.color === u.color;
        })
      ) ? null : "\u6CA1\u6709\u53EF\u4F11\u6B62\u4E14\u5361\u7EC4\u4E2D\u6709\u540C\u8272\u89D2\u8272\u5361\u7684\u53CB\u65B9\u89D2\u8272";
    case "neutral_clear_tea":
      return friendly.some((u) => isResting(state, u)) || enemies.some((u) => isResting(state, u)) ? null : "\u573A\u4E0A\u6CA1\u6709\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272";
    case "neutral_agency_leisure":
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "character" && UNSETTLED_WEATHER_MEMBERS.some((n) => d.name.includes(n));
      }) ? null : "\u5361\u7EC4\u4E2D\u6CA1\u6709\u540D\u5B57\u5E26\u6709\u795E\u5BAB\u5BFA\u5176\u65B9 / \u5929\u9699\u51DB\u97F3 / \u548C\u6CC9\u6E1A \u7684\u89D2\u8272\u5361";
    case "neutral_study_practice":
      return friendly.length > 0 || p.deck.some((c) => CARD_MAP[c.cardId]?.type === "character") ? null : "\u573A\u4E0A\u6CA1\u6709\u53CB\u65B9\u89D2\u8272\u4E14\u5361\u7EC4\u6CA1\u6709\u89D2\u8272\u5361";
    case "neutral_breakfast_service":
    case "neutral_after_school":
      return null;
    case "nagisa_thanks_day":
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "character" && d.name.includes("\u548C\u6CC9\u6E1A");
      }) ? null : "\u5361\u7EC4\u4E2D\u6CA1\u6709\u540D\u5B57\u5E26\u6709\u300C\u548C\u6CC9\u6E1A\u300D\u7684\u89D2\u8272\u5361";
    case "nagisa_confluence":
      return p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== "character" && (d.text.includes("\u559D\u5F69\u6807\u8BB0") || d.text.includes("\u559D\u5F69\u6307\u793A\u7269"));
      }) ? null : "\u5361\u7EC4\u4E2D\u6CA1\u6709\u8BB0\u8FF0\u6709\u300C\u559D\u5F69\u6807\u8BB0\u300D\u6216\u300C\u559D\u5F69\u6307\u793A\u7269\u300D\u7684\u6CD5\u672F\u5361";
    case "nagisa_gentle_meeting":
      return p.programs.some((c) => c !== null) ? null : "\u81EA\u5DF1\u573A\u4E0A\u6CA1\u6709\u8282\u76EE\u6CD5\u672F";
    case "neutral_shopping_street":
      return null;
    case "neutral_camp_breakfast": {
      const zones = [...p.deck, ...p.backstage];
      const hasChar = zones.some((c) => CARD_MAP[c.cardId]?.type === "character");
      const hasSpell = zones.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== "character";
      });
      return hasChar && hasSpell ? null : "\u5361\u7EC4\u4E0E\u540E\u53F0\u6CA1\u6709\u540C\u65F6\u5B58\u5728\u89D2\u8272\u5361\u548C\u6CD5\u672F\u5361";
    }
    case "neutral_care":
      return friendly.some((u) => !isResting(state, u)) ? null : "\u6CA1\u6709\u4E0D\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u53CB\u65B9\u89D2\u8272";
    case "neutral_holiday_rain": {
      const hasAny = p.programs.some((c) => c !== null) || p.field !== null || state.players[other(player)].programs.some((c) => c !== null) || state.players[other(player)].field !== null;
      return hasAny ? null : "\u573A\u4E0A\u6CA1\u6709\u53EF\u4EE5\u7834\u574F\u7684\u6CD5\u672F\u5361";
    }
    case "mio_desire": {
      if (p.aura <= 500) return "\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E 500 \u70B9\u624D\u80FD\u652F\u4ED8\uFF09";
      const hasTarget = p.deck.some((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "instant" && d.id !== "mio_desire";
      });
      return hasTarget ? null : "\u5361\u7EC4\u4E2D\u6CA1\u6709\u300C\u6E34\u6C42\u300D\u4EE5\u5916\u7684\u5373\u5174\u6CD5\u672F\u5361";
    }
    case "mio_sunset_longing":
      return p.aura > 500 ? null : "\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E 500 \u70B9\u624D\u80FD\u652F\u4ED8\uFF09";
    case "akane_memory_moonlight":
      return discoverBlueInstantForAkanePool().length > 0 ? null : "\u6CA1\u6709\u53EF\u53D1\u73B0\u7684\u5373\u5174\u6CD5\u672F\u5361";
    case "akane_old_tales_sea":
      return akaneUsedInstantCandidates(state, player).length > 0 ? null : "\u672C\u5C40\u5BF9\u6218\u4E2D\u5C1A\u672A\u4F7F\u7528\u8FC7\u5176\u4ED6\u5373\u5174\u6CD5\u672F";
    case "akane_celebration_solace":
      return null;
    case "akane_midnight_overtime": {
      if (p.aura <= 500) return "\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E 500 \u70B9\u624D\u80FD\u652F\u4ED8\uFF09";
      return p.deck.some((c) => CARD_MAP[c.cardId]?.type !== "character") ? null : "\u5361\u7EC4\u4E2D\u6CA1\u6709\u6CD5\u672F\u5361";
    }
    case "neutral_song_request":
      return discoverNeutralSpellPool("neutral_song_request").length > 0 ? null : "\u6CA1\u6709\u53EF\u53D1\u73B0\u7684\u4E2D\u7ACB\u901A\u7528\u6CD5\u672F\u5361";
    case "neutral_star_chorus":
      return friendly.length > 0 ? null : "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    // ── 新扩中立解牌与四色即兴法术施放校验 ──
    case "neutral_retire_order":
    case "neutral_temp_exit":
      return friendly.length + enemies.length > 0 ? null : "\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    case "red_baton_touch": {
      if (!friendly.some((u) => u.marks > 0)) return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272";
      return friendly.some((u) => u.marks < maxMarksOf(u.cardId)) ? null : "\u6CA1\u6709\u53EF\u63A5\u6536\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272";
    }
    case "red_counter_bloom":
      return friendly.length > 0 ? null : "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    case "yellow_temp_troupe":
      return findEmptySlot(p) >= 0 ? null : "\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u53EC\u5524\u4E34\u65F6\u5355\u4F4D";
    case "purple_backstage_offer":
      return p.backstage.length > 0 ? null : "\u4F60\u7684\u540E\u53F0\u6CA1\u6709\u5361\u724C";
    case "purple_stage_burial":
      return p.deck.some((c) => CARD_MAP[c.cardId]?.type === "character") ? null : "\u5361\u7EC4\u4E2D\u6CA1\u6709\u89D2\u8272\u5361";
    case "purple_revive_encore":
      if (findEmptySlot(p) < 0) return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u7A7A\u7684\u89D2\u8272\u4F4D";
      if (p.aura <= 500) return "\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E 500 \u70B9\u624D\u80FD\u652F\u4ED8 500 \u70B9\u4EE3\u4EF7\uFF09";
      return p.backstage.some((c) => CARD_MAP[c.cardId]?.type === "character" && !CARD_MAP[c.cardId]?.key) ? null : "\u540E\u53F0\u4E2D\u6CA1\u6709\u975E KEY \u7684\u89D2\u8272\u5361";
    case "yellow_sr_sac_heal":
    case "yellow_sr_sac_def":
      return friendly.length > 0 ? null : "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u53EF\u9001\u5165\u540E\u53F0\u7684\u89D2\u8272";
    case "neutral_grant_clearflow":
      return friendly.length + enemies.length > 0 ? null : "\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    case "neutral_destroy_max_atk":
    case "neutral_destroy_min_atk":
      return enemies.length > 0 ? null : "\u5BF9\u65B9\u573A\u4E0A\u6CA1\u6709\u89D2\u8272";
    default:
      return null;
  }
}
function getSpellCastError(state, handUid, slot) {
  const base = baseActionError(state);
  if (base) return base;
  const p = state.players[state.active];
  const card = p.hand.find((c) => c.uid === handUid);
  if (!card) return "\u624B\u724C\u4E2D\u6CA1\u6709\u8FD9\u5F20\u5361";
  const def = CARD_MAP[card.cardId];
  if (!def) return "\u672A\u77E5\u5361\u724C";
  if (def.type === "character") return "\u89D2\u8272\u5361\u9700\u8981\u901A\u8FC7\u767B\u573A\u4F7F\u7528";
  if (def.type === "program") {
    if (slot === void 0) {
      return p.programs.some((s) => s === null) ? null : `\u6CD5\u672F\u4F4D\u5DF2\u6EE1\uFF08${PROGRAM_SLOTS} \u683C\uFF09\uFF0C\u65E0\u6CD5\u65BD\u653E\u8282\u76EE`;
    }
    if (!Number.isInteger(slot) || slot < 0 || slot >= PROGRAM_SLOTS) return "\u65E0\u6548\u7684\u6CD5\u672F\u4F4D";
    if (p.programs[slot] !== null) return "\u8BE5\u6CD5\u672F\u4F4D\u5DF2\u7ECF\u88AB\u5360\u7528";
    return null;
  }
  if (def.type === "field") return null;
  return instantUsable(state, state.active, def.id);
}
function getHeroSkillError(state) {
  const base = baseActionError(state);
  if (base) return base;
  const p = state.players[state.active];
  const hero = HERO_MAP[p.heroId];
  if (hero?.passiveSkill) return `\u300C${hero.skillName}\u300D\u662F\u88AB\u52A8\u6280\u80FD\uFF0C\u4F1A\u5728\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\u81EA\u52A8\u53D1\u52A8`;
  if (p.heroSkillUsed) return "\u672C\u56DE\u5408\u7684\u82F1\u96C4\u6280\u80FD\u5DF2\u7ECF\u4F7F\u7528\u8FC7\u4E86";
  switch (p.heroId) {
    case "hero_nagisa":
      return unitsOf(state, state.active).some((u) => u.marks >= 1) ? null : "\u6CA1\u6709\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272";
    case "hero_mio":
      return p.deck.length > 0 || p.hand.length > 0 ? null : "\u66F2\u5E93\u4E0E\u624B\u724C\u5747\u4E3A\u7A7A\uFF0C\u65E0\u6CD5\u53D1\u52A8\u300C\u6708\u4E0B\u4F4E\u8BED\u300D";
    case "hero_kihou":
      return null;
    case "hero_akane":
      return unitsOf(state, state.active).length > 0 ? null : "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
    default:
      return "\u672A\u77E5\u82F1\u96C4\u6280\u80FD";
  }
}
function getEndTurnError(state) {
  return baseActionError(state);
}
function handleSummon(state, action) {
  const relayUids = action.relayUids ?? [];
  const relayCheerSubs = action.relayCheerSubs ?? 0;
  const err2 = getSummonError(state, action.handUid, action.slot, action.position, relayUids, relayCheerSubs);
  if (err2) return err2;
  const active = state.active;
  const p = state.players[active];
  const card = p.hand.find((c) => c.uid === action.handUid);
  const def = CARD_MAP[card.cardId];
  p.hand = p.hand.filter((c) => c.uid !== card.uid);
  if (p.normalSummonUsed && (p.extraSummonsLeft ?? 0) > 0) {
    p.extraSummonsLeft = Math.max(0, (p.extraSummonsLeft ?? 0) - 1);
    p.extraSummonsUsed = (p.extraSummonsUsed ?? 0) + 1;
    addLog(state, `\u989D\u5916\u767B\u573A\uFF1A\u672C\u56DE\u5408\u5DF2\u989D\u5916\u767B\u573A ${p.extraSummonsUsed} \u6B21`, "system");
  }
  p.normalSummonUsed = true;
  p.cardsPlayedThisTurn = (p.cardsPlayedThisTurn ?? 0) + 1;
  if (relayCheerSubs > 0) {
    const used = consumeCheerTokens(state, active, relayCheerSubs * 2, relayUids);
    addLog(
      state,
      `\u4EA4\u63A5\uFF1A\u4EE5 ${relayCheerSubs * 2} \u679A\u559D\u5F69\u7D20\u6750\uFF08\u559D\u5F69\u6807\u8BB0 ${used.marks} / \u559D\u5F69\u6307\u793A\u7269 ${used.counters}\uFF09\u4EE3\u66FF ${relayCheerSubs} \u4EFD\u4EA4\u63A5\u7D20\u6750`,
      "system"
    );
  }
  for (const ruid of relayUids) {
    const loc = findUnit(state, ruid);
    if (!loc || loc.player !== active) continue;
    const released = loc.unit;
    p.units[loc.slot] = null;
    if (released.isToken) {
      addLog(state, `\u4EA4\u63A5\uFF1A\u300C${released.name}\u300DToken \u9000\u573A`, "system");
    } else {
      p.backstage.push({ uid: released.uid, cardId: released.cardId, owner: active });
      addLog(state, `\u4EA4\u63A5\uFF1A\u300C${released.name}\u300D\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
    }
  }
  const unit = makeUnitFromDef(def.id, active, card.uid, {
    enteredTurn: state.turnNumber,
    position: action.position,
    baseAtk: (def.atk ?? 0) + (card.bonusAtk ?? 0),
    baseDef: (def.def ?? 0) + (card.bonusDef ?? 0),
    keywords: Array.from(/* @__PURE__ */ new Set([...def.keywords ?? [], ...card.grantKeywords ?? []]))
  });
  p.units[action.slot] = unit;
  refreshFogStats(state);
  addLog(
    state,
    `\u300C${nameOf(state, active)}\u300D\u5E38\u89C4\u767B\u573A\u300C${unit.name}\u300D\uFF08${positionLabel(unit.position)}\uFF09`,
    "effect"
  );
  triggerFieldOnDefenseEnter(state, active);
  if (state.phase === "ended") return null;
  const isRelaySummon = (def.relay ?? 0) > 0 || relayUids.length > 0 || relayCheerSubs > 0;
  if (isRelaySummon) {
    if ((p.relaysThisTurn ?? 0) === 0 && p.programs.some((c) => c?.cardId === "purple_relay_echo")) {
      p.extraSummonsLeft = (p.extraSummonsLeft ?? 0) + 1;
      addLog(
        state,
        `\u8282\u76EE\u300C\u4EA4\u63A5\u56DE\u54CD\u300D\uFF1A\u672C\u56DE\u5408\u7B2C\u4E00\u6B21\u4EA4\u63A5\uFF0C\u672C\u56DE\u5408\u989D\u5916\u83B7\u5F97 1 \u6B21\u53EC\u5524\u89D2\u8272\u7684\u673A\u4F1A\uFF08\u5F53\u524D\u5269\u4F59\u989D\u5916\u767B\u573A ${p.extraSummonsLeft} \u6B21\uFF09`,
        "effect"
      );
    }
    p.relaysThisTurn = (p.relaysThisTurn ?? 0) + 1;
  }
  triggerOnPlay(state, unit);
  return null;
}
function setTargetPending(state, player, prompt, candidates, meta) {
  if (candidates.length === 0) return;
  state.pending = {
    kind: "select_target",
    player,
    prompt,
    candidates,
    meta
  };
}
function grantRandomBlueCharToHand(state, owner, label) {
  if (isEnded(state)) return;
  const pool = Object.values(CARD_MAP).filter((c) => c.color === "blue" && c.type === "character");
  if (pool.length === 0) return;
  const idx = Math.floor(rand(state) * pool.length);
  const picked = pool[idx];
  addCardToHand(state, owner, { uid: `c${state.nextUid++}`, cardId: picked.id, owner });
  addLog(state, `${label}\uFF1A\u968F\u673A\u5C06 1 \u5F20\u82CD\u8272\u89D2\u8272\u5361\u300C${picked.name}\u300D\u52A0\u5165\u624B\u724C`, "effect");
}
function triggerOnPlay(state, unit) {
  if (state.phase !== "playing") return;
  const owner = unit.owner;
  const opponent = other(owner);
  const p = state.players[owner];
  switch (unit.cardId) {
    case "mio_trial_song": {
      grantRandomBlueCharToHand(state, owner, "\u300C\u8BD5\u5531-\u6708\u57CE\u6FAA\u300D\u767B\u573A");
      break;
    }
    case "yellow_overlimit_rei": {
      addLog(state, "\u300C\u8D85\u9650\u9F13\u624B\xB7\u70C8\u300D\uFF1A\u767B\u573A\u4EE3\u4EF7\uFF0C\u5DF1\u65B9\u5076\u50CF\u5931\u53BB 800 \u70B9\u6C14\u573A", "effect");
      loseAura(state, owner, 800, "\u300C\u8D85\u9650\u9F13\u624B\xB7\u70C8\u300D\u7684\u767B\u573A\u4EE3\u4EF7");
      break;
    }
    case "yellow_flash_star": {
      unit.tempLeaveAt = state.turnNumber;
      addLog(state, "\u300C\u4E00\u77AC\u5DE8\u661F\xB7\u70C1\u300D\uFF1A\u95EA\u8000\u4EC5\u6B64\u4E00\u66F2\u2014\u2014\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\u5C06\u9000\u573A\u9001\u5165\u540E\u53F0", "effect");
      break;
    }
    case "yellow_overdrive_queen": {
      if (findEmptySlot(p) < 0) break;
      const t = summonToken(state, owner, "token_sub", {
        atk: 500,
        def: 800,
        name: "\u4F34\u821E\u66FF\u8EAB",
        keywords: ["spotlight"],
        text: "\u4E34\u65F6\u5355\u4F4D\uFF1A\u805A\u5149\u3002\u5728\u4F60\u7684\u4E0B\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09\u3002"
      });
      if (t) {
        t.tempLeaveAt = state.turnNumber + 2;
        addLog(state, "\u300C\u8D85\u9891\u4E3B\u5531\xB7\u714C\u300D\uFF1A\u4E34\u65F6\u5355\u4F4D\u300C\u4F34\u821E\u66FF\u8EAB\u300D\u767B\u573A\u52A9\u9635\uFF08\u4E0B\u6B21\u4F60\u7684\u56DE\u5408\u7ED3\u675F\u65F6\u9000\u573A\uFF09", "effect");
      }
      break;
    }
    case "purple_archivist_mei": {
      const unitsInBack = p.backstage.length;
      const steps = Math.min(3, Math.floor(unitsInBack / 3));
      const bonus = steps * 300;
      if (bonus > 0) {
        grantUnitStats(state, unit, bonus, bonus);
        addLog(state, `\u300C\u6863\u6848\u7BA1\u7406\u5458\xB7\u5BD0\u300D\uFF1A\u540E\u53F0\u5171 ${unitsInBack} \u5F20\u5361\uFF0C\u821E\u53F0\u80FD\u529B\u4E0E\u821E\u53F0\u7ECF\u9A8C\u6C38\u4E45 +${bonus}/+${bonus}`, "effect");
      } else {
        addLog(state, `\u300C\u6863\u6848\u7BA1\u7406\u5458\xB7\u5BD0\u300D\uFF1A\u540E\u53F0\u4EC5 ${unitsInBack} \u5F20\u5361\uFF08\u4E0D\u8DB3 3 \u5F20\uFF09\uFF0C\u672A\u83B7\u5F97\u6570\u503C\u52A0\u6210`, "effect");
      }
      break;
    }
    case "red_sweet_singer": {
      const ids = unitsOf(state, owner).filter((u) => u.marks < maxMarksOf(u.cardId)).map((u) => u.uid);
      setTargetPending(state, owner, "\u751C\u5FC3\u4E3B\u5531\xB7\u5FC3\uFF1A\u9009\u62E9\u8981\u653E\u7F6E\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "add_mark"
      });
      break;
    }
    case "nagisa_cook": {
      openCookChoice(state, owner, unit.uid, 2);
      break;
    }
    case "yellow_stage_manager_yuzu": {
      summonToken(state, owner, "token_stick");
      break;
    }
    case "red_center_sayo": {
      const others = unitsOf(state, owner).filter((u) => u.uid !== unit.uid && u.marks < maxMarksOf(u.cardId));
      if (others.length > 0) {
        for (const u of others) addMarkToUnit(state, owner, u);
        addLog(
          state,
          `\u300C\u95EA\u8000 Center\xB7\u5C0F\u591C\u300D\uFF1A\u4E3A\u5176\u4ED6\u53CB\u65B9\u89D2\u8272\u653E\u7F6E\u559D\u5F69\u6807\u8BB0\uFF08${others.map((u) => `\u300C${u.name}\u300D`).join("\u3001")}\uFF09`,
          "effect"
        );
      }
      break;
    }
    case "purple_weird_actor_sho": {
      const spells = p.backstage.filter((c) => CARD_MAP[c.cardId]?.type !== "character");
      if (spells.length > 0) {
        const idx = Math.floor(rand(state) * spells.length);
        const [card] = spells.splice(idx, 1);
        const bsIdx = p.backstage.findIndex((c) => c.uid === card.uid);
        if (bsIdx >= 0) p.backstage.splice(bsIdx, 1);
        addCardToHand(state, owner, card);
        addLog(state, `\u300C\u602A\u6F14\xB7\u5BB5\u300D\uFF1A\u4ECE\u540E\u53F0\u968F\u673A\u5C06 1 \u5F20\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C`, "effect");
      }
      break;
    }
    case "purple_finale_witch": {
      const foes = unitsOf(state, opponent);
      if (foes.length === 0) break;
      let topAtk = foes[0];
      let topDef = foes[0];
      for (const u of foes) {
        if (atkOf(u) > atkOf(topAtk)) topAtk = u;
        if (defOf(u) > defOf(topDef)) topDef = u;
      }
      const targets = topAtk.uid === topDef.uid ? [topAtk] : [topAtk, topDef];
      addLog(
        state,
        `\u300C\u7EC8\u5E55\u9B54\u5973\u300D\u767B\u573A\uFF1A\u9501\u5B9A\u821E\u53F0\u80FD\u529B\u6700\u9AD8\u300C${topAtk.name}\u300D\u4E0E\u821E\u53F0\u7ECF\u9A8C\u6700\u9AD8\u300C${topDef.name}\u300D\uFF0C\u76F4\u63A5\u7834\u574F`,
        "effect"
      );
      destroyUnits(state, targets, "effect");
      break;
    }
    case "white_guest_star": {
      const ids = unitsOf(state, owner).filter((u) => u.uid !== unit.uid).map((u) => u.uid);
      setTargetPending(
        state,
        owner,
        "\u5BA2\u4E32\u5609\u5BBE\uFF1A\u9009\u62E9\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +500 \u7684\u5176\u4ED6\u53CB\u65B9\u89D2\u8272",
        ids,
        { op: "temp_atk", value: 500 }
      );
      break;
    }
    // ── M2 新卡：登场效果 ──
    case "white_light_crew": {
      if (unit.position === "defense") {
        addLog(state, `\u300C\u706F\u5149\u7EC4\xB7\u8424\u300D\uFF1A\u4EE5\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, owner);
      }
      break;
    }
    case "white_mc_chan": {
      addLog(state, `\u300C\u4E32\u573A MC\xB7\u5C0F\u6EE1\u300D\uFF1A\u62BD 1 \u5F20\u724C`, "effect");
      drawOne(state, owner);
      break;
    }
    case "red_cheer_squad": {
      if (unitsOf(state, owner).some((u) => u.marks >= 1)) {
        addLog(state, `\u300C\u5E94\u63F4\u56E2\xB7\u54B2\u300D\uFF1A\u573A\u4E0A\u6709\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, owner);
      }
      break;
    }
    case "akari_solo_spotlight": {
      addMarkToUnit(state, owner, unit);
      addLog(
        state,
        `\u300C\u706F\xB7\u805A\u5149\u72EC\u5531\u300D\uFF1A\u7ED9\u81EA\u5DF1\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08${unit.marks}/${maxMarksOf(unit.cardId)}\uFF09`,
        "effect"
      );
      break;
    }
    case "akari_first_live": {
      if (unitsOf(state, owner).some((u) => u.marks >= 1)) {
        healHero(state, owner, 1e3, "\u300C\u706F\xB7\u6700\u521D\u7684\u821E\u53F0\u300D");
      }
      break;
    }
    case "yellow_step_dancer": {
      const othersAttacked = unitsOf(state, owner).some(
        (u) => u.uid !== unit.uid && u.attacksUsed > 0
      );
      if (othersAttacked) {
        addLog(state, `\u300C\u8DC3\u52A8\u821E\u8005\xB7\u5C0F\u6B65\u300D\uFF1A\u672C\u56DE\u5408\u6709\u5176\u4ED6\u89D2\u8272\u653B\u51FB\u8FC7\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, owner);
      }
      break;
    }
    case "ritsu_opening_dance": {
      summonToken(state, owner, "token_stick");
      break;
    }
    case "blue_accompanist_shiori": {
      const hasOtherDefense = unitsOf(state, owner).some(
        (u) => u.uid !== unit.uid && u.position === "defense"
      );
      if (hasOtherDefense) {
        addLog(state, `\u300C\u4F34\u594F\u8005\xB7\u8BD7\u7EC7\u300D\uFF1A\u63A7\u5236\u5176\u4ED6\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, owner);
      }
      break;
    }
    case "mio_tuning_fork": {
      openPickTop2(
        state,
        owner,
        "\u6FAA\xB7\u97F3\u53C9\uFF1A\u9009\u62E9 1 \u5F20\u52A0\u5165\u624B\u724C\uFF0C\u53E6 1 \u5F20\u7F6E\u4E8E\u724C\u5E93\u5E95",
        "\u300C\u6FAA\xB7\u97F3\u53C9\u300D"
      );
      break;
    }
    case "mio_keyboard_duo": {
      const hasOtherDefense = unitsOf(state, owner).some(
        (u) => u.uid !== unit.uid && u.position === "defense"
      );
      if (hasOtherDefense) {
        grantUnitStats(state, unit, 0, 1e3, { temp: true });
        addLog(state, `\u300C\u6FAA\xB7\u53CC\u4EBA\u952E\u76D8\u300D\uFF1A\u63A7\u5236\u5176\u4ED6\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u672C\u56DE\u5408\u821E\u53F0\u7ECF\u9A8C +1000`, "effect");
      }
      break;
    }
    case "purple_standin_shizuku": {
      if (p.backstage.length > 0) {
        addLog(state, `\u300C\u66FF\u89D2\xB7\u96EB\u300D\uFF1A\u540E\u53F0\u6709\u5361\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, owner);
      }
      break;
    }
    case "yoru_masked_act": {
      if (p.backstage.length > 0) {
        const idx = Math.floor(rand(state) * p.backstage.length);
        const [card] = p.backstage.splice(idx, 1);
        addCardToHand(state, owner, card);
        addLog(state, `\u300C\u591C\xB7\u5047\u9762\u602A\u6F14\u300D\uFF1A\u4ECE\u540E\u53F0\u968F\u673A\u5C06 1 \u5F20\u5361\u52A0\u5165\u624B\u724C`, "effect");
      }
      break;
    }
    // ── 神宫寺其方专属角色登场效果 ──
    case "kihou_fog_moon": {
      const candidates = [...p.deck, ...p.backstage].filter((c) => (CARD_MAP[c.cardId]?.text ?? "").includes("\u96FE\u6C14\u6307\u793A\u7269")).map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: "select_fog_card",
          player: owner,
          prompt: "\u96FE\u6708-\u795E\u5BAB\u5BFA\u5176\u65B9\uFF1A\u4ECE\u5361\u7EC4\u6216\u540E\u53F0\u9009\u62E9 1 \u5F20\u8BB0\u8FF0\u6709\u300C\u96FE\u6C14\u6307\u793A\u7269\u300D\u7684\u5361\u52A0\u5165\u624B\u724C",
          candidates
        };
      } else {
        addLog(state, `\u300C\u96FE\u6708-\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\uFF1A\u5361\u7EC4\u4E0E\u540E\u53F0\u6CA1\u6709\u8BB0\u8FF0\u6709\u300C\u96FE\u6C14\u6307\u793A\u7269\u300D\u7684\u5361`, "system");
      }
      break;
    }
    case "kihou_sakura_path": {
      addFog(state, opponent, 1, "\u300C\u6A31\u9014\u4E4B\u4E0A-\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\u767B\u573A");
      break;
    }
    // ── 天隙凛音专属角色登场效果 ──
    case "rinne_storm_thunder": {
      const all = [...unitsOf(state, owner), ...unitsOf(state, opponent)];
      const rested = [];
      for (const u of all) {
        if (isResting(state, u)) continue;
        u.disabledUntilTurn = Math.max(u.disabledUntilTurn, state.turnNumber + 2);
        rested.push(`\u300C${u.name}\u300D`);
      }
      addLog(
        state,
        rested.length > 0 ? `\u300C\u66B4\u96E8\u72C2\u96F7-\u5929\u9699\u51DB\u97F3\u300D\uFF1A${rested.join("\u3001")} \u8FDB\u5165\u4F11\u6B62\u72B6\u6001\uFF08\u76F4\u5230\u4F60\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF09` : `\u300C\u66B4\u96E8\u72C2\u96F7-\u5929\u9699\u51DB\u97F3\u300D\uFF1A\u573A\u4E0A\u6CA1\u6709\u4E0D\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272`,
        "effect"
      );
      break;
    }
    case "rinne_swift_thunder": {
      resolveSwiftThunderDraw(state, owner, "\u300C\u8FC5\u96F7\u75BE\u884C-\u5929\u9699\u51DB\u97F3\u300D\u767B\u573A");
      break;
    }
    // ── 月城澪专属角色登场效果 ──
    case "mio_lake_fairy": {
      const opened = openDiscoverBlueSpell(state, owner, "\u6E56\u4E2D\u4ED9\u5973-\u6708\u57CE\u6FAA");
      if (!opened) addLog(state, `\u300C\u6E56\u4E2D\u4ED9\u5973-\u6708\u57CE\u6FAA\u300D\uFF1A\u6CA1\u6709\u53EF\u53D1\u73B0\u7684\u84DD\u8272\u6CD5\u672F\u5361`, "system");
      break;
    }
    case "mio_moon_shadow": {
      openMoonShadowPay(state, owner, unit.uid, "\u5BF9\u5F71\u9080\u6708-\u6708\u57CE\u6FAA");
      break;
    }
    case "akane_opening_curtain": {
      refreshAkaneOpeningBonus(state);
      const bonus = unit.kaikaBonus ?? 0;
      addLog(
        state,
        bonus > 0 ? `\u300C\u5F00\u5E55\u66F2-\u6850\u751F\u831C\u300D\uFF1A\u540E\u53F0\u4E2D\u5361\u540D\u4E0D\u540C\u7684\u6CD5\u672F\u4F7F\u5176\u83B7\u5F97 +${bonus} \u821E\u53F0\u80FD\u529B\u548C\u821E\u53F0\u7ECF\u9A8C\uFF08\u5F53\u524D ${atkOf(unit)}/${defOf(unit)}\uFF09` : `\u300C\u5F00\u5E55\u66F2-\u6850\u751F\u831C\u300D\uFF1A\u540E\u53F0\u6682\u65E0\u53EF\u8BA1\u6570\u7684\u6CD5\u672F\uFF0C\u672A\u83B7\u5F97\u52A0\u6210`,
        "effect"
      );
      break;
    }
    case "mio_moon_wave": {
      const progs = p.programs.filter((c) => c !== null);
      const cost = progs.length * 100;
      if (cost > 0 && p.aura <= cost) {
        addLog(
          state,
          `\u300C\u6708\u6D6A-\u6708\u57CE\u6FAA\u300D\uFF1A\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E ${cost} \u70B9\u624D\u80FD\u652F\u4ED8\uFF09\uFF0C\u672A\u80FD\u6DFB\u52A0\u6F6E\u6C50\u6307\u793A\u7269`,
          "system"
        );
        break;
      }
      if (cost > 0) loseAura(state, owner, cost, `\u300C\u6708\u6D6A-\u6708\u57CE\u6FAA\u300D\u767B\u573A\u652F\u4ED8 ${cost} \u70B9\u6C14\u573A`);
      if (isEnded(state)) break;
      if (progs.length === 0) {
        addLog(state, `\u300C\u6708\u6D6A-\u6708\u57CE\u6FAA\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u8282\u76EE\u6CD5\u672F`, "system");
        break;
      }
      for (const prog of progs) prog.tideCounters = (prog.tideCounters ?? 0) + 1;
      addLog(
        state,
        `\u300C\u6708\u6D6A-\u6708\u57CE\u6FAA\u300D\uFF1A\u652F\u4ED8 ${cost} \u70B9\u6C14\u573A\uFF0C\u4E3A\u5DF1\u65B9\u573A\u4E0A ${progs.length} \u4E2A\u8282\u76EE\u6CD5\u672F\u5404\u6DFB\u52A0 1 \u4E2A\u6F6E\u6C50\u6307\u793A\u7269`,
        "effect"
      );
      break;
    }
    case "neutral_lighting_director": {
      const ids = unitsOf(state, owner).filter((u) => u.uid !== unit.uid).map((u) => u.uid);
      setTargetPending(
        state,
        owner,
        "\u706F\u5149\u603B\u76D1\xB7\u6F88\uFF1A\u9009\u62E9 1 \u4E2A\u5176\u4ED6\u53CB\u65B9\u89D2\u8272\uFF0C\u672C\u56DE\u5408\u5176\u821E\u53F0\u80FD\u529B +500 \u5E76\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21",
        ids,
        { op: "temp_atk_extra", value: 500 }
      );
      break;
    }
    case "neutral_chief_director": {
      const candidates = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && (d.type === "program" || d.type === "field");
      }).map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: "select_deck",
          player: owner,
          prompt: "\u603B\u5BFC\u6F14\xB7\u6634\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u8282\u76EE\u6216\u573A\u5730\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C",
          candidates,
          meta: { searchProgramOrField: true, sourceName: "\u603B\u5BFC\u6F14\xB7\u6634" }
        };
      } else {
        addLog(state, `\u300C\u603B\u5BFC\u6F14\xB7\u6634\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u8282\u76EE\u6216\u573A\u5730\u6CD5\u672F\u5361`, "system");
      }
      break;
    }
    case "neutral_star_legend_ling": {
      const critical = isCriticalAura(p.aura, MAX_AURA);
      const amount = critical ? 2e3 : 1e3;
      if (critical) {
        addLog(
          state,
          `\u300C\u661F\u89C1\u4F20\u8BF4\xB7\u7FCE\u300D\uFF1A\u5782\u5371\u751F\u6548\uFF08\u5DF1\u65B9\u6C14\u573A ${p.aura} \uFF1C \u4E0A\u9650\u7684\u4E00\u534A ${MAX_AURA / 2}\uFF09\uFF0C\u8FFD\u52A0\u4E3A\u56DE\u590D 2000 / \u51CF\u5C11 2000`,
          "effect"
        );
      }
      addAuraUncapped(state, owner, amount, "\u300C\u661F\u89C1\u4F20\u8BF4\xB7\u7FCE\u300D");
      if (isEnded(state)) break;
      loseAura(state, opponent, amount, "\u300C\u661F\u89C1\u4F20\u8BF4\xB7\u7FCE\u300D");
      break;
    }
    case "neutral_keyboard_seiwa": {
      if (p.hand.length < 3) {
        addLog(state, `\u300C\u952E\u76D8\u624B\xB7\u9752\u79BE\u300D\uFF1A\u767B\u573A\u65F6\u624B\u724C\u5C11\u4E8E 3 \u5F20\uFF08\u5F53\u524D ${p.hand.length} \u5F20\uFF09\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, owner);
      }
      break;
    }
    case "neutral_chorus_mentor": {
      const ids = unitsOf(state, owner).filter((u) => u.uid !== unit.uid && u.marks < maxMarksOf(u.cardId)).map((u) => u.uid);
      setTargetPending(
        state,
        owner,
        "\u548C\u58F0\u6307\u5BFC\xB7\u4E66\u7434\uFF1A\u9009\u62E9\u8981\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u5176\u4ED6\u53CB\u65B9\u89D2\u8272",
        ids,
        { op: "add_mark" }
      );
      break;
    }
    case "neutral_star_conductor": {
      const others = unitsOf(state, owner).filter((u) => u.uid !== unit.uid);
      let added = 0;
      for (const u of others) added += addMarkToUnit(state, owner, u, 1);
      addLog(
        state,
        added > 0 ? `\u300C\u661F\u89C1\u6307\u6325\xB7\u6714\u300D\uFF1A\u6307\u6325\u5F00\u6F14\uFF0C\u4E3A\u5176\u4ED6\u53CB\u65B9\u89D2\u8272\u5171\u653E\u7F6E ${added} \u679A\u559D\u5F69\u6807\u8BB0` : `\u300C\u661F\u89C1\u6307\u6325\xB7\u6714\u300D\u767B\u573A\uFF1A\u573A\u4E0A\u6CA1\u6709\u53EF\u653E\u7F6E\u559D\u5F69\u6807\u8BB0\u7684\u5176\u4ED6\u53CB\u65B9\u89D2\u8272`,
        "effect"
      );
      break;
    }
    default:
      break;
  }
}
function triggerDeath(state, unit) {
  if (state.phase === "ended") return;
  switch (unit.cardId) {
    case "mio_trial_song": {
      grantRandomBlueCharToHand(state, unit.owner, "\u300C\u8BD5\u5531-\u6708\u57CE\u6FAA\u300D\u8C22\u5E55");
      break;
    }
    case "blue_harmony_cheng":
      addLog(state, `\u300C\u548C\u58F0\xB7\u6F84\u300D\u8C22\u5E55\uFF1A\u62BD 1 \u5F20\u724C`, "effect");
      drawOne(state, unit.owner);
      break;
    case "blue_bass_na":
      healHero(state, unit.owner, 1e3, "\u300C\u9547\u573A\u8D1D\u65AF\xB7\u51EA\u300D\u8C22\u5E55");
      break;
    case "kihou_i_gaze": {
      const opponent = other(unit.owner);
      addFog(state, opponent, 1, "\u300C\u6211\u671B\u6211-\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\u8C22\u5E55");
      if (isEnded(state)) break;
      const layers = state.players[opponent].fog;
      addAuraUncapped(state, unit.owner, layers * 500, "\u300C\u6211\u671B\u6211-\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\u8C22\u5E55");
      break;
    }
    case "kihou_sakura_path":
      addFog(state, other(unit.owner), 1, "\u300C\u6A31\u9014\u4E4B\u4E0A-\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\u8C22\u5E55");
      break;
    case "rinne_swift_thunder":
      resolveSwiftThunderDraw(state, unit.owner, "\u300C\u8FC5\u96F7\u75BE\u884C-\u5929\u9699\u51DB\u97F3\u300D\u8C22\u5E55");
      break;
    case "akane_early_bus": {
      const p = state.players[unit.owner];
      const selfName = CARD_MAP[unit.cardId]?.name ?? "";
      const cands = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "character" && d.name.includes("\u6850\u751F\u831C") && d.name !== selfName;
      });
      if (cands.length > 0) {
        const pick = cands[Math.floor(rand(state) * cands.length)];
        const di = p.deck.findIndex((c) => c.uid === pick.uid);
        if (di >= 0) p.deck.splice(di, 1);
        addLog(
          state,
          `\u300C\u8D76\u65E9\u73ED-\u6850\u751F\u831C\u300D\u8C22\u5E55\uFF1A\u968F\u673A\u5C06\u300C${CARD_MAP[pick.cardId]?.name ?? "\u89D2\u8272\u5361"}\u300D\u52A0\u5165\u624B\u724C`,
          "effect"
        );
        addCardToHand(state, unit.owner, pick);
      } else {
        addLog(state, `\u300C\u8D76\u65E9\u73ED-\u6850\u751F\u831C\u300D\u8C22\u5E55\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u5176\u4ED6\u540D\u5B57\u5E26\u6709\u300C\u6850\u751F\u831C\u300D\u7684\u89D2\u8272\u5361`, "system");
      }
      break;
    }
    case "neutral_stagehand_trainee": {
      healHero(state, unit.owner, 500, "\u300C\u573A\u52A1\u5B66\u5F92\xB7\u5C0F\u6817\u300D\u8C22\u5E55");
      break;
    }
    case "neutral_stage_foreman": {
      const token = summonToken(state, unit.owner, "token_sub", {
        keywords: ["spotlight"],
        text: "\u805A\u5149\u3002\u7531\u573A\u52A1\u4E3B\u4EFB\u8C03\u5EA6\u7684\u66FF\u8865\uFF0C\u5B88\u5907\u8868\u793A\u767B\u573A\u3002"
      });
      if (token) {
        addLog(state, `\u300C\u573A\u52A1\u4E3B\u4EFB\xB7\u94C1\u4E5F\u300D\u8C22\u5E55\uFF1A\u7ACB\u5373\u8C03\u5EA6 1 \u4E2A\u5E26\u300C\u805A\u5149\u300D\u7684\u66FF\u8865\u9876\u4E0A\uFF08${atkOf(token)}/${defOf(token)}\uFF09`, "effect");
      } else {
        addLog(state, `\u300C\u573A\u52A1\u4E3B\u4EFB\xB7\u94C1\u4E5F\u300D\u8C22\u5E55\uFF1A\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u672A\u80FD\u53EC\u5524\u66FF\u8865`, "system");
      }
      break;
    }
    default:
      break;
  }
}
function destroyUnits(state, units, reason) {
  const removed = [];
  for (const target of units) {
    const loc = findUnit(state, target.uid);
    if (!loc) continue;
    const p = state.players[loc.player];
    p.units[loc.slot] = null;
    removed.push(loc.unit);
    if (loc.unit.isToken) {
      addLog(state, `\u300C${loc.unit.name}\u300DToken \u79BB\u573A\u6D88\u5931`, "system");
    } else {
      p.backstage.push({ uid: loc.unit.uid, cardId: loc.unit.cardId, owner: loc.player });
      addLog(
        state,
        `\u300C${loc.unit.name}\u300D\u88AB${reason === "battle" ? "\u6218\u6597" : "\u6548\u679C"}\u7834\u574F\uFF0C\u9001\u5165\u540E\u53F0`,
        "system"
      );
    }
  }
  const ordered = [...removed].sort((a, b) => {
    const av = a.owner === state.active ? 0 : 1;
    const bv = b.owner === state.active ? 0 : 1;
    return av - bv;
  });
  for (const unit of ordered) {
    if (unit.isToken) continue;
    if (state.phase === "ended") break;
    triggerDeath(state, unit);
  }
}
function leaveFieldByFlash(state, unit, when) {
  const loc = findUnit(state, unit.uid);
  if (!loc) return;
  const p = state.players[loc.player];
  p.units[loc.slot] = null;
  const timing = when === "attack" ? "\u653B\u51FB\u540E" : "\u4E0B\u4E2A\u6211\u65B9\u56DE\u5408\u7ED3\u675F\u65F6";
  if (loc.unit.isToken) {
    addLog(state, `\u300C${loc.unit.name}\u300D\u5FEB\u95EA\uFF1A${timing}\u79BB\u573A\u6D88\u5931`, "effect");
  } else {
    p.backstage.push({ uid: loc.unit.uid, cardId: loc.unit.cardId, owner: loc.player });
    addLog(state, `\u300C${loc.unit.name}\u300D\u5FEB\u95EA\uFF1A${timing}\u79BB\u573A\uFF0C\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "effect");
  }
}
function triggerFlashAfterAttack(state, attacker) {
  if (isEnded(state)) return;
  const loc = findUnit(state, attacker.uid);
  if (!loc || !loc.unit.keywords.includes("flash")) return;
  leaveFieldByFlash(state, loc.unit, "attack");
}
function triggerFlashEndTurn(state, player) {
  if (isEnded(state)) return;
  const p = state.players[player];
  const outgoing = p.units.filter(
    (u) => !!u && u.keywords.includes("flash") && u.enteredTurn !== state.turnNumber
  );
  for (const unit of outgoing) {
    if (isEnded(state)) return;
    leaveFieldByFlash(state, unit, "endTurn");
  }
}
function akaneUsedInstantCandidates(state, player) {
  const used = state.players[player].usedInstantIds ?? [];
  const out = [];
  for (const id of used) {
    if (id === "akane_old_tales_sea") continue;
    const d = CARD_MAP[id];
    if (!d || d.type !== "instant") continue;
    if (!out.includes(id)) out.push(id);
  }
  return out;
}
function openDiscoverAkane(state, player, pool, sourceName) {
  const defs = pool === "akaneBlueInstant" ? discoverBlueInstantForAkanePool() : akaneUsedInstantCandidates(state, player).map((id) => CARD_MAP[id]).filter((d) => !!d);
  if (defs.length === 0) return false;
  const remaining = [...defs];
  const picks = [];
  while (picks.length < 3 && remaining.length > 0) {
    const idx = Math.floor(rand(state) * remaining.length);
    picks.push(remaining.splice(idx, 1)[0]);
  }
  state.pending = {
    kind: "discover",
    player,
    prompt: pool === "akaneBlueInstant" ? `${sourceName}\uFF1A\u53D1\u73B0 1 \u5F20\u6765\u81EA\u82CD\u8272\u901A\u7528\u6216\u5176\u4ED6\u82CD\u7CFB\u89D2\u8272\u7684\u5373\u5174\u6CD5\u672F\uFF08\u4E09\u9009\u4E00\uFF09` : `${sourceName}\uFF1A\u53D1\u73B0 1 \u5F20\u672C\u5C40\u5BF9\u6218\u4E2D\u4F60\u4F7F\u7528\u8FC7\u7684\u5176\u4ED6\u5373\u5174\u6CD5\u672F\uFF08\u4E09\u9009\u4E00\uFF09`,
    candidates: picks.map((c) => c.id),
    meta: {
      sourceName,
      discoverPool: pool,
      ...pool === "akaneBlueInstant" ? { shuffleCopies: 4 } : { spreadCopies: true }
    }
  };
  return true;
}
function openDiscoverBlueSpell(state, player, sourceName) {
  const remaining = [...discoverBlueSpellPool()];
  if (remaining.length === 0) return false;
  const picks = [];
  while (picks.length < 3 && remaining.length > 0) {
    const idx = Math.floor(rand(state) * remaining.length);
    picks.push(remaining.splice(idx, 1)[0]);
  }
  state.pending = {
    kind: "discover",
    player,
    prompt: `${sourceName}\uFF1A\u53D1\u73B0 1 \u5F20\u4EFB\u610F\u84DD\u8272\u6CD5\u672F\u5361\uFF08\u4E09\u9009\u4E00\uFF09`,
    candidates: picks.map((c) => c.id),
    meta: { sourceName }
  };
  return true;
}
function openDiscoverNeutralSpell(state, player, sourceName) {
  const remaining = discoverNeutralSpellPool("neutral_song_request");
  if (remaining.length === 0) return false;
  const picks = [];
  while (picks.length < 3 && remaining.length > 0) {
    const idx = Math.floor(rand(state) * remaining.length);
    picks.push(remaining.splice(idx, 1)[0]);
  }
  state.pending = {
    kind: "discover",
    player,
    prompt: `${sourceName}\uFF1A\u53D1\u73B0 1 \u5F20\u4E2D\u7ACB\u901A\u7528\u6CD5\u672F\u5361\uFF08\u4E09\u9009\u4E00\uFF09`,
    candidates: picks.map((c) => c.id),
    meta: { sourceName, discoverPool: "neutralSpell" }
  };
  return true;
}
function triggerMoonWaveTideGain(state, player, gained) {
  if (gained <= 0 || isEnded(state)) return;
  for (const u of unitsOf(state, player)) {
    if (u.cardId !== "mio_moon_wave") continue;
    grantUnitStats(state, u, gained, gained);
    addLog(
      state,
      `\u300C${u.name}\u300D\uFF1A\u6F6E\u6C50\u6307\u793A\u7269\u4E3A\u5DF1\u65B9\u56DE\u590D ${gained} \u70B9\u6C14\u573A\uFF0C\u83B7\u5F97 +${gained}/+${gained}\uFF08\u5F53\u524D ${atkOf(u)}/${defOf(u)}\uFF09`,
      "effect"
    );
  }
}
function triggerTideCounters(state, player) {
  const p = state.players[player];
  for (const prog of p.programs) {
    if (!prog || isEnded(state)) continue;
    const count = prog.tideCounters ?? 0;
    if (count <= 0) continue;
    const nm = CARD_MAP[prog.cardId]?.name ?? "\u8282\u76EE";
    const before = p.aura;
    healHero(state, player, count * 100, `\u8282\u76EE\u300C${nm}\u300D\u7684\u6F6E\u6C50\u6307\u793A\u7269`);
    const gained = p.aura - before;
    if (gained > 0) triggerMoonWaveTideGain(state, player, gained);
  }
}
function openMoonShadowPay(state, player, unitUid, sourceName) {
  const p = state.players[player];
  const candidates = ["100", "200", "300", "400", "500", "600"].filter((v) => p.aura > Number(v));
  if (candidates.length === 0) {
    addLog(state, `\u300C${sourceName}\u300D\uFF1A\u6C14\u573A\u4E0D\u8DB3\uFF08\u81F3\u5C11\u9700\u8981\u591A\u4E8E 100 \u70B9\u624D\u80FD\u652F\u4ED8\uFF09\uFF0C\u65E0\u6CD5\u9009\u62E9\u652F\u4ED8\u6863\u4F4D`, "system");
    return;
  }
  state.pending = {
    kind: "select_pay_tier",
    player,
    prompt: `\u300C${sourceName}\u300D\uFF1A\u9009\u62E9\u8981\u652F\u4ED8\u7684\u6863\u4F4D\uFF08100\uFF5E600 \u70B9\u6C14\u573A\uFF09`,
    candidates,
    meta: { sourceName, sourceUid: unitUid }
  };
}
function triggerInstantCopyQueue(state, player, castCard) {
  if (isEnded(state)) return;
  const p = state.players[player];
  const queue = p.instantCopyQueue ?? [];
  if (queue.length === 0) return;
  const cost = queue[0];
  p.instantCopyQueue = queue.slice(1);
  const nm = CARD_MAP[castCard.cardId]?.name ?? "\u6CD5\u672F";
  if (p.aura <= cost) {
    addLog(
      state,
      `\u300C\u6DF1\u6D77\u9C7C\u5BAB-\u6708\u57CE\u6FAA\u300D\uFF1A\u6C14\u573A\u4E0D\u8DB3\uFF08\u9700\u8981\u591A\u4E8E ${cost} \u70B9\u624D\u80FD\u652F\u4ED8\uFF09\uFF0C\u672A\u80FD\u590D\u5236\u300C${nm}\u300D`,
      "system"
    );
    return;
  }
  loseAura(state, player, cost, `\u300C\u6DF1\u6D77\u9C7C\u5BAB-\u6708\u57CE\u6FAA\u300D\u652F\u4ED8 ${cost} \u70B9\u6C14\u573A`);
  if (isEnded(state)) return;
  const copy = { uid: `c${state.nextUid++}`, cardId: castCard.cardId, owner: player };
  addCardToHand(state, player, copy);
  addLog(
    state,
    `\u300C\u6DF1\u6D77\u9C7C\u5BAB-\u6708\u57CE\u6FAA\u300D\uFF1A\u652F\u4ED8 ${cost} \u70B9\u6C14\u573A\uFF0C\u5C06\u300C${nm}\u300D\u7684 1 \u5F20\u590D\u5236\u52A0\u5165\u624B\u724C`,
    "effect"
  );
}
function handleChangePosition(state, action) {
  const err2 = getChangePositionError(state, action.unitUid);
  if (err2) return err2;
  const loc = findUnit(state, action.unitUid);
  const unit = loc.unit;
  unit.position = unit.position === "attack" ? "defense" : "attack";
  unit.positionChanged = true;
  addLog(
    state,
    `\u300C${nameOf(state, state.active)}\u300D\u5C06\u300C${unit.name}\u300D\u5207\u6362\u4E3A${positionLabel(unit.position)}`,
    "effect"
  );
  return null;
}
function handleDeclareAttack(state, action) {
  const err2 = getAttackerError(state, action.attackerUid) ?? getAttackTargetError(state, action.attackerUid, action.targetUid, action.targetHero);
  if (err2) return err2;
  const active = state.active;
  const foe = other(active);
  const attackerLoc = findUnit(state, action.attackerUid);
  const attacker = attackerLoc.unit;
  const otherAttacked = unitsOf(state, active).some(
    (u) => u.uid !== attacker.uid && u.attacksUsed > 0
  );
  attacker.attacksUsed += 1;
  if (attacker.cardId === "yellow_dancer_aoi" && otherAttacked) {
    grantUnitStats(state, attacker, 500, 0, { temp: true });
    addLog(state, `\u300C\u6D3B\u529B\u821E\u8005\xB7\u8475\u300D\uFF1A\u8FDE\u51FB\u751F\u6548\uFF0C\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +500`, "effect");
  }
  triggerFieldOnAttack(state, active);
  if (state.phase === "ended") return null;
  if (attacker.keywords.includes("haste") || attacker.keywords.includes("flash")) {
    for (const fp of [0, 1]) {
      if (state.players[fp].field?.cardId !== "ritsu_center_stage") continue;
      grantUnitStats(state, attacker, 1e3, 0, { temp: true });
      addLog(state, `\u573A\u5730\u300C\u5F8B\xB7\u5168\u573A\u7126\u70B9\u300D\uFF1A\u901F\u6F14/\u5FEB\u95EA\u89D2\u8272\u300C${attacker.name}\u300D\u653B\u51FB\uFF0C\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +1000`, "effect");
    }
  }
  const a = atkOf(attacker);
  if (action.targetHero) {
    const foeBefore = state.players[foe].aura;
    damageHero(
      state,
      foe,
      a,
      `\u300C${attacker.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${a}\uFF09\u76F4\u63A5\u653B\u51FB\u300C${nameOf(state, foe)}\u300D\uFF0C\u9020\u6210 ${a} \u70B9\u6218\u6597\u4F24\u5BB3`
    );
    const dealt = Math.min(a, foeBefore);
    if (attacker.keywords.includes("charm") && dealt > 0) {
      healHero(state, active, dealt, `\u300C${attacker.name}\u300D\u7684\u8FF7\u4EBA`);
    }
  } else {
    const targetLoc = findUnit(state, action.targetUid);
    const target = targetLoc.unit;
    if (target.position === "attack") {
      const t = atkOf(target);
      if (a > t) {
        addLog(
          state,
          `\u300C${attacker.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${a}\uFF09\u51FB\u7834\u653B\u51FB\u8868\u793A\u7684\u300C${target.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${t}\uFF09`,
          "battle"
        );
        destroyUnits(state, [target], "battle");
        damageHero(state, foe, a - t, `\u51FB\u7834\u653B\u51FB\u8868\u793A\u7684\u5DEE\u503C\u6218\u6597\u4F24\u5BB3\uFF08${a} \u2212 ${t} = ${a - t}\uFF09`);
        if (attacker.keywords.includes("charm")) {
          healHero(state, active, a - t, `\u300C${attacker.name}\u300D\u7684\u8FF7\u4EBA`);
        }
      } else if (a < t) {
        addLog(
          state,
          `\u300C${attacker.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${a}\uFF09\u4E0D\u654C\u653B\u51FB\u8868\u793A\u7684\u300C${target.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${t}\uFF09\uFF0C\u88AB\u7834\u574F`,
          "battle"
        );
        destroyUnits(state, [attacker], "battle");
        damageHero(
          state,
          active,
          t - a,
          `\u300C${target.name}\u300D\u7684\u6218\u6597\u4F24\u5BB3 ${t - a} \u70B9`
        );
      } else {
        addLog(
          state,
          `\u300C${attacker.name}\u300D\u4E0E\u300C${target.name}\u300D\u821E\u53F0\u80FD\u529B\u540C\u4E3A ${a}\u2014\u2014\u76F8\u6740\uFF01\u53CC\u65B9\u7834\u574F`,
          "battle"
        );
        destroyUnits(state, [attacker, target], "battle");
      }
    } else {
      const d = defOf(target);
      if (a > d) {
        addLog(
          state,
          `\u300C${attacker.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${a}\uFF09\u51FB\u7834\u5B88\u5907\u8868\u793A\u7684\u300C${target.name}\u300D\uFF08\u821E\u53F0\u7ECF\u9A8C ${d}\uFF09`,
          "battle"
        );
        destroyUnits(state, [target], "battle");
        const hasPierce = attacker.keywords.includes("pierce");
        const hasClear = attacker.keywords.includes("clearflow");
        if (hasPierce || hasClear) {
          const hurt = a - d;
          const foeBefore = state.players[foe].aura;
          const kwLabel = hasPierce && hasClear ? "\u7834\u9632\u4E0E\u6E05\u900F" : hasPierce ? "\u7834\u9632" : "\u6E05\u900F";
          if (hurt > 0) {
            damageHero(state, foe, hurt, `\u300C${attacker.name}\u300D\u7684${kwLabel}\u6548\u679C\u9020\u6210 ${hurt} \u70B9\u6218\u6597\u4F24\u5BB3`);
            const dealt = Math.min(hurt, foeBefore);
            if (attacker.keywords.includes("charm") && dealt > 0) {
              healHero(state, active, dealt, `\u300C${attacker.name}\u300D\u7684\u8FF7\u4EBA`);
            }
          }
        }
      } else if (a < d) {
        addLog(
          state,
          `\u300C${attacker.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${a}\uFF09\u672A\u80FD\u51FB\u7834\u5B88\u5907\u8868\u793A\u7684\u300C${target.name}\u300D\uFF08\u821E\u53F0\u7ECF\u9A8C ${d}\uFF09`,
          "battle"
        );
        damageHero(state, active, d - a, `\u300C${attacker.name}\u300D\u53D7\u5230 ${d - a} \u70B9\u6218\u6597\u4F24\u5BB3`);
      } else {
        addLog(
          state,
          `\u300C${attacker.name}\u300D\uFF08\u821E\u53F0\u80FD\u529B ${a}\uFF09\u4E0E\u5B88\u5907\u8868\u793A\u7684\u300C${target.name}\u300D\uFF08\u821E\u53F0\u7ECF\u9A8C ${d}\uFF09\u76F8\u62B5\uFF0C\u65E0\u4E8B\u53D1\u751F`,
          "battle"
        );
      }
    }
  }
  triggerFlashAfterAttack(state, attacker);
  return null;
}
function handleCastSpell(state, action) {
  const active = state.active;
  const p = state.players[active];
  const card = p.hand.find((c) => c.uid === action.handUid);
  if (!card) return "\u624B\u724C\u4E2D\u6CA1\u6709\u8FD9\u5F20\u5361";
  const def = CARD_MAP[card.cardId];
  if (!def) return "\u672A\u77E5\u5361\u724C";
  let slot = action.slot;
  if (def.type === "program" && slot === void 0) {
    const empty = p.programs.findIndex((s) => s === null);
    if (empty < 0) return `\u6CD5\u672F\u4F4D\u5DF2\u6EE1\uFF08${PROGRAM_SLOTS} \u683C\uFF09\uFF0C\u65E0\u6CD5\u65BD\u653E\u8282\u76EE`;
    slot = empty;
  }
  const err2 = getSpellCastError(state, action.handUid, slot);
  if (err2) return err2;
  p.hand = p.hand.filter((c) => c.uid !== card.uid);
  p.cardsPlayedThisTurn = (p.cardsPlayedThisTurn ?? 0) + 1;
  if (def.type === "program") {
    if (def.duration !== void 0) card.duration = def.duration;
    if (def.id === "akane_hype_peak") card.hypeStep = 500;
    p.programs[slot] = card;
    addLog(state, `\u300C${nameOf(state, active)}\u300D\u65BD\u653E\u8282\u76EE\u300C${def.name}\u300D\u5230\u6CD5\u672F\u4F4D ${slot + 1}`, "effect");
    return null;
  }
  if (def.type === "field") {
    if (p.field) {
      const oldName = CARD_MAP[p.field.cardId]?.name ?? "\u573A\u5730";
      p.backstage.push(p.field);
      addLog(state, `\u573A\u5730\u300C${oldName}\u300D\u88AB\u66FF\u6362\uFF0C\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
    }
    if (def.duration !== void 0) card.duration = def.duration;
    p.field = card;
    addLog(state, `\u300C${nameOf(state, active)}\u300D\u65BD\u653E\u573A\u5730\u300C${def.name}\u300D`, "effect");
    return null;
  }
  if (def.id === "kihou_quiet_night" || def.id === "mio_true_curtain" || def.id === "neutral_star_chorus" || def.id === "neutral_retire_order") {
    p.banished.push(card);
    addLog(state, `\u300C${nameOf(state, active)}\u300D\u65BD\u653E\u5373\u5174\u6CD5\u672F\u300C${def.name}\u300D\uFF08\u4F7F\u7528\u540E\u4ECE\u6E38\u620F\u4E2D\u9664\u5916\uFF09`, "effect");
  } else {
    p.backstage.push(card);
    addLog(state, `\u300C${nameOf(state, active)}\u300D\u65BD\u653E\u5373\u5174\u6CD5\u672F\u300C${def.name}\u300D`, "effect");
  }
  p.usedInstantIds = [...p.usedInstantIds ?? [], def.id];
  p.instantIdsThisTurn = [...p.instantIdsThisTurn ?? [], def.id];
  p.spellsCastThisTurn = (p.spellsCastThisTurn ?? 0) + 1;
  let finaleBuffed = 0;
  for (const hc of p.hand) {
    if (hc.cardId !== "akane_perfect_finale") continue;
    hc.bonusAtk = (hc.bonusAtk ?? 0) + 100;
    hc.bonusDef = (hc.bonusDef ?? 0) + 100;
    finaleBuffed += 1;
  }
  if (finaleBuffed > 0) {
    addLog(
      state,
      `\u300C\u5B8C\u7F8E\u8C22\u5E55-\u6850\u751F\u831C\u300D\uFF1A\u4F7F\u7528\u5373\u5174\u6CD5\u672F\u300C${def.name}\u300D\uFF0C\u624B\u724C\u4E2D\u7684 ${finaleBuffed} \u5F20\u5404\u83B7\u5F97 +100/+100`,
      "effect"
    );
  }
  resolveInstant(state, active, def.id, card.uid);
  triggerInstantCopyQueue(state, active, card);
  triggerAfterInstantCast(state, active);
  return null;
}
function triggerAfterInstantCast(state, player) {
  if (isEnded(state)) return;
  const singers = unitsOf(state, player).filter((u) => u.cardId === "blue_spell_singer");
  for (const s of singers) {
    if (isEnded(state)) break;
    if (!findUnit(state, s.uid)) continue;
    addLog(state, `\u300C\u548F\u5531\u8005\xB7\u6D9F\u300D\uFF1A\u5373\u5174\u6CD5\u672F\u4F59\u6CE2\u5171\u9E23\uFF0C\u5BF9\u5BF9\u65B9\u9020\u6210 200 \u70B9\u6548\u679C\u4F24\u5BB3`, "effect");
    loseAura(state, other(player), 200, "\u300C\u548F\u5531\u8005\xB7\u6D9F\u300D\u7684\u6CD5\u672F\u5171\u9E23");
  }
}
function resolveInstant(state, player, cardId, sourceUid) {
  const p = state.players[player];
  switch (cardId) {
    case "red_cute_declaration": {
      const ids = unitsOf(state, player).filter((u) => u.marks < maxMarksOf(u.cardId)).map((u) => u.uid);
      setTargetPending(state, player, "\u53EF\u7231\u5BA3\u8A00\uFF1A\u9009\u62E9\u8981\u653E\u7F6E\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "add_mark",
        drawIfTwo: true
      });
      break;
    }
    case "red_full_cheer": {
      healHero(state, player, 1e3, "\u300C\u6EE1\u5FC3\u5E94\u63F4\u300D");
      if (state.phase === "ended") break;
      const ids = unitsOf(state, player).filter((u) => u.marks < maxMarksOf(u.cardId)).map((u) => u.uid);
      setTargetPending(state, player, "\u6EE1\u5FC3\u5E94\u63F4\uFF1A\u9009\u62E9\u8981\u653E\u7F6E\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "add_mark"
      });
      break;
    }
    case "yellow_stick_sea": {
      for (let i = 0; i < 2; i++) {
        if (state.phase === "ended") break;
        const t = summonToken(state, player, "token_stick");
        if (!t) break;
      }
      break;
    }
    case "yellow_rhythm": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u8FDE\u51FB\u5F8B\u52A8\uFF1A\u9009\u62E9\u672C\u56DE\u5408\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "extra_attack",
        value: 1
      });
      break;
    }
    case "blue_gaze": {
      const ids = unitsOf(state, other(player)).map((u) => u.uid);
      setTargetPending(state, player, "\u82CD\u8272\u89C6\u7EBF\uFF1A\u9009\u62E9\u8981\u4F11\u6B62\u7684\u654C\u65B9\u89D2\u8272", ids, {
        op: "disable",
        drawIfAttack: true
      });
      break;
    }
    case "blue_silence_requiem": {
      const ids = unitsOf(state, other(player)).filter((u) => u.position === "defense").map((u) => u.uid);
      setTargetPending(state, player, "\u9759\u9ED8\u9547\u9B42\u66F2\uFF1A\u9009\u62E9\u8981\u7834\u574F\u7684\u654C\u65B9\u5B88\u5907\u8868\u793A\u89D2\u8272", ids, {
        op: "destroy"
      });
      break;
    }
    case "purple_secret_deal": {
      loseAura(state, player, 1e3, "\u300C\u79D8\u5BC6\u4EA4\u6613\u300D");
      if (state.phase === "ended") break;
      addLog(state, `\u300C\u79D8\u5BC6\u4EA4\u6613\u300D\uFF1A\u62BD 2 \u5F20\u724C`, "effect");
      drawCards(state, player, 2);
      break;
    }
    case "purple_twin_stand_in": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u53CC\u751F\u66FF\u8EAB\uFF1A\u9009\u62E9\u8981\u590D\u5236\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "make_token_copy"
      });
      break;
    }
    case "purple_encore_song": {
      const candidates = p.backstage.filter((c) => CARD_MAP[c.cardId]?.type === "character").map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: "select_backstage_character",
          player,
          prompt: "\u5B89\u53EF\u66F2\uFF1A\u9009\u62E9 1 \u5F20\u540E\u53F0\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C",
          candidates
        };
      }
      break;
    }
    case "white_universal_cheer": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u4E07\u80FD\u5E94\u63F4\uFF1A\u9009\u62E9\u672C\u56DE\u5408 +500/+500 \u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "temp_buff",
        value: 500
      });
      break;
    }
    case "white_stage_support": {
      addLog(state, `\u300C\u573A\u52A1\u652F\u63F4\u300D\uFF1A\u62BD 2 \u5F20\u724C`, "effect");
      drawCards(state, player, 2);
      break;
    }
    case "white_temp_sub": {
      summonToken(state, player, "token_sub");
      break;
    }
    case "white_rehearsal": {
      addLog(state, `\u300C\u5F69\u6392\u65F6\u95F4\u300D\uFF1A\u62BD 1 \u5F20\u724C`, "effect");
      drawOne(state, player);
      break;
    }
    case "white_encore_call": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u5B89\u53EF\u547C\u58F0\uFF1A\u9009\u62E9\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +1000 \u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "temp_atk",
        value: 1e3
      });
      break;
    }
    // ── M2 新卡：即兴法术 ──
    case "white_double_rehearsal": {
      addLog(state, `\u300C\u8FDE\u756A\u5F69\u6392\u300D\uFF1A\u62BD 1 \u5F20\u724C`, "effect");
      drawOne(state, player);
      if (state.phase === "ended") break;
      if (unitsOf(state, player).filter((u) => u.position === "defense").length >= 2) {
        addLog(state, `\u300C\u8FDE\u756A\u5F69\u6392\u300D\uFF1A\u6709 2 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u518D\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, player);
      }
      break;
    }
    case "white_stage_rig": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u821E\u53F0\u88C5\u7F6E\uFF1A\u9009\u62E9\u672C\u56DE\u5408\u821E\u53F0\u7ECF\u9A8C +1000 \u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "temp_def",
        value: 1e3,
        drawAfter: 1
      });
      break;
    }
    case "red_heartbeat": {
      healHero(state, player, 500, "\u300C\u5FC3\u8DF3\u8282\u62CD\u300D");
      if (state.phase === "ended") break;
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u5FC3\u8DF3\u8282\u62CD\uFF1A\u9009\u62E9\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +500 \u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "temp_atk",
        value: 500
      });
      break;
    }
    case "akari_sweet_encore": {
      const ids = unitsOf(state, player).filter((u) => u.marks >= 2).map((u) => u.uid);
      setTargetPending(
        state,
        player,
        "\u706F\xB7\u751C\u5FC3\u5B89\u53EF\uFF1A\u9009\u62E9\u5E26 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272",
        ids,
        { op: "mark_extra", value: 500 }
      );
      break;
    }
    case "yellow_encore_beat": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u5B89\u53EF\u8282\u62CD\uFF1A\u9009\u62E9\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +500 \u4E14\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "temp_atk_extra",
        value: 500
      });
      break;
    }
    case "ritsu_double_encore": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u5F8B\xB7\u4E8C\u6BB5\u5B89\u53EF\uFF1A\u9009\u62E9\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "extra_attack_haste",
        value: 500
      });
      break;
    }
    case "ritsu_wave": {
      for (let i = 0; i < 2; i++) {
        if (state.phase === "ended") break;
        const t = summonToken(state, player, "token_stick");
        if (!t) break;
      }
      if (state.phase === "ended") break;
      if (unitsOf(state, player).filter((u) => u.keywords.includes("spotlight")).length >= 3) {
        addLog(state, `\u300C\u5F8B\xB7\u4EBA\u6D6A\u300D\uFF1A\u573A\u4E0A\u6709 3 \u4E2A\u4EE5\u4E0A\u805A\u5149\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, player);
      }
      break;
    }
    case "blue_cool_judgment": {
      const ids = unitsOf(state, other(player)).filter((u) => u.position === "attack").map((u) => u.uid);
      setTargetPending(state, player, "\u51B7\u9759\u5224\u65AD\uFF1A\u9009\u62E9\u8981\u4F11\u6B62\u7684\u654C\u65B9\u653B\u51FB\u8868\u793A\u89D2\u8272", ids, {
        op: "disable",
        drawAfter: 1
      });
      break;
    }
    case "mio_cool_encore": {
      const ids = unitsOf(state, other(player)).filter((u) => u.position === "defense").map((u) => u.uid);
      setTargetPending(state, player, "\u6FAA\xB7\u51B7\u9759\u8C22\u5E55\uFF1A\u9009\u62E9\u8981\u7834\u574F\u7684\u654C\u65B9\u5B88\u5907\u8868\u793A\u89D2\u8272", ids, {
        op: "destroy",
        drawIfTwoDefense: true
      });
      break;
    }
    case "purple_curtain_swap": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u5E55\u540E\u6362\u573A\uFF1A\u9009\u62E9\u8981\u9001\u5165\u540E\u53F0\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "backstage_draw",
        drawAfter: 1
      });
      break;
    }
    case "yoru_secret_script": {
      loseAura(state, player, 500, "\u300C\u591C\xB7\u79D8\u5BC6\u5267\u672C\u300D");
      if (state.phase === "ended") break;
      const candidates = p.backstage.filter((c) => c.uid !== sourceUid && CARD_MAP[c.cardId]?.type !== "character").map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: "select_backstage_spell",
          player,
          prompt: "\u591C\xB7\u79D8\u5BC6\u5267\u672C\uFF1A\u9009\u62E9 1 \u5F20\u540E\u53F0\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C",
          candidates
        };
      }
      break;
    }
    case "yoru_curtain_call": {
      const ids = unitsOf(state, other(player)).filter((u) => u.position === "defense").map((u) => u.uid);
      setTargetPending(state, player, "\u591C\xB7\u8C22\u5E55\u9000\u573A\uFF1A\u9009\u62E9\u8981\u9001\u5165\u540E\u53F0\u7684\u654C\u65B9\u5B88\u5907\u8868\u793A\u89D2\u8272", ids, {
        op: "bounce_enemy_draw",
        drawAfter: 1
      });
      break;
    }
    // ── 神宫寺其方专属即兴法术 ──
    case "kihou_quiet_night": {
      const candidates = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.color === "purple" && d.type === "character";
      }).map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: "select_deck",
          player,
          prompt: "\u4E0D\u6613\u7684\u5B89\u9759\u591C\u665A\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u7D2B\u8272\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C",
          candidates,
          meta: {
            searchColor: "purple",
            searchType: "character",
            sourceName: "\u4E0D\u6613\u7684\u5B89\u9759\u591C\u665A",
            fogIfNameIncludes: "\u795E\u5BAB\u5BFA\u5176\u65B9",
            fogAmount: 2
          }
        };
      }
      break;
    }
    case "kihou_fading_curtain": {
      let sent = 0;
      for (const unit of [...unitsOf(state, player)]) {
        if (state.phase === "ended") break;
        const loc = findUnit(state, unit.uid);
        if (!loc) continue;
        p.units[loc.slot] = null;
        if (unit.isToken) {
          addLog(state, `\u300C${unit.name}\u300DToken \u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
          continue;
        }
        p.backstage.push({ uid: unit.uid, cardId: unit.cardId, owner: player });
        sent += 1;
        addLog(state, `\u300C\u6DE1\u51FA\u7684\u8C22\u5E55\u300D\uFF1A\u300C${unit.name}\u300D\u88AB\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
        addFog(state, other(player), 1, "\u300C\u6DE1\u51FA\u7684\u8C22\u5E55\u300D");
        if (isEnded(state)) break;
        healHero(state, player, 200, "\u300C\u6DE1\u51FA\u7684\u8C22\u5E55\u300D");
      }
      if (sent === 0 && !isEnded(state)) {
        addLog(state, `\u300C\u6DE1\u51FA\u7684\u8C22\u5E55\u300D\uFF1A\u6CA1\u6709\u53EF\u9001\u5165\u540E\u53F0\u7684\u89D2\u8272\u5361`, "system");
      }
      break;
    }
    case "kihou_light_fog": {
      const ids = unitsOf(state, player).map((u) => u.uid);
      setTargetPending(state, player, "\u5149\u96FE\uFF1A\u9009\u62E9\u8981\u9001\u5165\u540E\u53F0\u7684\u6211\u65B9\u89D2\u8272\uFF08\u53D1\u52A8\u4EE3\u4EF7\uFF09", ids, {
        op: "send_self_then_enemy"
      });
      break;
    }
    case "kihou_like_smoke": {
      const opponent = other(player);
      addAuraUncapped(state, opponent, 1e3, "\u300C\u5982\u70DF\u5982\u70AB\u300D");
      if (state.phase === "ended") break;
      addFog(state, opponent, 1, "\u300C\u5982\u70DF\u5982\u70AB\u300D");
      break;
    }
    // ── 天隙凛音专属即兴法术 ──
    case "rinne_electro_beat": {
      const n = unitsOf(state, player).filter((u) => isResting(state, u)).length;
      addLog(state, `\u300C\u7535\u5B50\u8282\u62CD\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u4F11\u6B62\u89D2\u8272 ${n} \u4E2A\uFF0C\u62BD ${n} \u5F20\u724C`, "effect");
      if (n > 0) drawCards(state, player, n);
      break;
    }
    case "rinne_no_homework": {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, "\u8BFE\u65E0\u5FE7\uFF1A\u9009\u62E9 1 \u4E2A\u89D2\u8272\uFF08\u672A\u4F11\u6B62\u5219\u4F11\u6B62\u5E76 +200/+300\uFF0C\u5DF2\u4F11\u6B62\u5219 +400/+600\uFF09", ids, {
        op: "rest_buff",
        value: 200,
        defValue: 300,
        restAtk: 400,
        restDef: 600
      });
      break;
    }
    // ── 中立新一批即兴法术 ──
    case "neutral_wake_up": {
      const ids = unitsOf(state, player).filter(
        (u) => !isResting(state, u) && p.deck.some((c) => {
          const d = CARD_MAP[c.cardId];
          return !!d && d.type === "character" && d.color === u.color;
        })
      ).map((u) => u.uid);
      setTargetPending(
        state,
        player,
        "\u4E0D\u60F3\u8D77\u5E8A\uFF1A\u9009\u62E9 1 \u4E2A\u672A\u4F11\u6B62\u7684\u53CB\u65B9\u89D2\u8272\uFF08\u4F11\u6B62\u5E76 +200/+200\uFF0C\u968F\u673A\u52A0\u5165 1 \u5F20\u540C\u8272\u89D2\u8272\u5361\uFF09",
        ids,
        { op: "wakeup_rest", sourceName: "\u4E0D\u60F3\u8D77\u5E8A" }
      );
      break;
    }
    case "neutral_clear_tea": {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].filter((u) => isResting(state, u)).map((u) => u.uid);
      setTargetPending(
        state,
        player,
        "\u8BF7\u7528\u6E05\u8336\uFF1A\u9009\u62E9 1 \u4E2A\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272\uFF08\u83B7\u5F97\u901F\u6F14\u4E0E +300 \u821E\u53F0\u80FD\u529B\uFF09",
        ids,
        { op: "tea_haste", value: 300, sourceName: "\u8BF7\u7528\u6E05\u8336" }
      );
      break;
    }
    case "neutral_agency_leisure": {
      const candidates = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "character" && UNSETTLED_WEATHER_MEMBERS.some((n) => d.name.includes(n));
      });
      if (candidates.length > 0) {
        const chosen = candidates[Math.floor(rand(state) * candidates.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        chosen.bonusDef = (chosen.bonusDef ?? 0) + 500;
        addCardToHand(state, player, chosen);
        addLog(
          state,
          `\u300C\u4E8B\u52A1\u6240\u95F2\u60C5\u300D\uFF1A\u4ECE\u5361\u7EC4\u968F\u673A\u5C06\u300C${CARD_MAP[chosen.cardId]?.name ?? "\u89D2\u8272\u5361"}\u300D\u52A0\u5165\u624B\u724C\uFF0C\u5E76\u4F7F\u5176\u821E\u53F0\u7ECF\u9A8C +500`,
          "effect"
        );
      } else {
        addLog(state, `\u300C\u4E8B\u52A1\u6240\u95F2\u60C5\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u89D2\u8272\u5361`, "system");
      }
      break;
    }
    case "neutral_study_practice": {
      const candidates = [];
      if (unitsOf(state, player).length > 0) candidates.push("atk");
      if (p.deck.some((c) => CARD_MAP[c.cardId]?.type === "character")) candidates.push("draw");
      if (candidates.length === 0) {
        addLog(state, `\u300C\u5B66\u8BC6\u4FEE\u884C\u300D\uFF1A\u573A\u4E0A\u6CA1\u6709\u53CB\u65B9\u89D2\u8272\u4E14\u5361\u7EC4\u6CA1\u6709\u89D2\u8272\u5361`, "system");
        break;
      }
      state.pending = {
        kind: "select_study_mode",
        player,
        prompt: "\u5B66\u8BC6\u4FEE\u884C\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C",
        candidates,
        meta: { sourceName: "\u5B66\u8BC6\u4FEE\u884C" }
      };
      break;
    }
    case "neutral_breakfast_service": {
      addAuraUncapped(state, 0, 1e3, "\u300C\u65E9\u9910\u670D\u52A1\u300D");
      addAuraUncapped(state, 1, 1e3, "\u300C\u65E9\u9910\u670D\u52A1\u300D");
      break;
    }
    case "neutral_after_school": {
      const diff = Math.abs(state.players[0].aura - state.players[1].aura);
      const n = Math.min(3, Math.floor(diff / 1e3));
      addLog(state, `\u300C\u653E\u8BFE\u540E\u300D\uFF1A\u53CC\u65B9\u5076\u50CF\u6C14\u573A\u76F8\u5DEE ${diff}\uFF0C\u62BD ${n} \u5F20\u5361`, "effect");
      if (n > 0) drawCards(state, player, n);
      break;
    }
    // ── 和泉渚专属即兴法术 ──
    case "nagisa_thanks_day": {
      const candidates = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "character" && d.name.includes("\u548C\u6CC9\u6E1A");
      }).map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: "select_deck",
          player,
          prompt: "\u62A5\u6069\u4E0E\u5165\u804C\u65E5\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u540D\u5B57\u5E26\u6709\u300C\u548C\u6CC9\u6E1A\u300D\u7684\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C",
          candidates,
          meta: {
            searchNameIncludes: ["\u548C\u6CC9\u6E1A"],
            searchType: "character",
            drawAfter: 1,
            sourceName: "\u62A5\u6069\u4E0E\u5165\u804C\u65E5"
          }
        };
      }
      break;
    }
    case "nagisa_confluence": {
      const candidates = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== "character" && (d.text.includes("\u559D\u5F69\u6807\u8BB0") || d.text.includes("\u559D\u5F69\u6307\u793A\u7269"));
      }).map((c) => c.uid);
      if (candidates.length > 0) {
        state.pending = {
          kind: "select_deck",
          player,
          prompt: "\u6C47\u6D41\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u8BB0\u8FF0\u6709\u300C\u559D\u5F69\u6807\u8BB0\u300D\u6216\u300C\u559D\u5F69\u6307\u793A\u7269\u300D\u7684\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C",
          candidates,
          meta: { searchCheerSpell: true, sourceName: "\u6C47\u6D41" }
        };
      }
      break;
    }
    case "nagisa_gentle_meeting": {
      addAuraUncapped(state, player, 500, "\u300C\u6E29\u67D4\u7684\u76F8\u9047\u300D");
      if (state.phase === "ended") break;
      const ids = p.programs.filter((c) => c !== null).map((c) => c.uid);
      if (ids.length > 0) {
        state.pending = {
          kind: "select_program",
          player,
          prompt: "\u6E29\u67D4\u7684\u76F8\u9047\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u5F20\u8282\u76EE\u6CD5\u672F\uFF0C\u4E3A\u5176\u653E\u7F6E 1 \u679A\u559D\u5F69\u6307\u793A\u7269",
          candidates: ids,
          meta: { programOp: "program_counter", value: 1, sourceName: "\u6E29\u67D4\u7684\u76F8\u9047" }
        };
      }
      break;
    }
    // ── 中立新一批：即兴法术 ──
    case "neutral_shopping_street": {
      const candidates = shoppingCandidates(state, player, []);
      if (candidates.length <= 2) {
        for (const c of candidates) {
          applyShoppingEffect(state, player, c);
          if (state.phase === "ended") break;
        }
      } else {
        state.pending = {
          kind: "select_shopping_mode",
          player,
          prompt: "\u5546\u5E97\u8857\u91C7\u8D2D\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\uFF08\u5171\u9009\u62E9 2 \u9879\uFF0C\u4E0D\u53EF\u91CD\u590D\uFF09",
          candidates,
          meta: { remaining: 2, sourceName: "\u5546\u5E97\u8857\u91C7\u8D2D" }
        };
      }
      break;
    }
    case "neutral_camp_breakfast": {
      const zones = [...p.deck, ...p.backstage];
      const ids = zones.filter((c) => CARD_MAP[c.cardId]?.type === "character").map((c) => c.uid);
      if (ids.length > 0) {
        state.pending = {
          kind: "select_zone_card",
          player,
          prompt: "\u5408\u5BBF\u65E5\u7684\u65E9\u9910\uFF1A\u4ECE\u5361\u7EC4\u6216\u540E\u53F0\u9009\u62E9 1 \u5F20\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C",
          candidates: ids,
          meta: { zoneStage: "character", sourceName: "\u5408\u5BBF\u65E5\u7684\u65E9\u9910", sourceUid }
        };
      }
      break;
    }
    case "neutral_care": {
      const ids = unitsOf(state, player).filter((u) => !isResting(state, u)).map((u) => u.uid);
      setTargetPending(
        state,
        player,
        "\u5475\u62A4\uFF1A\u9009\u62E9 1 \u4E2A\u4E0D\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u53CB\u65B9\u89D2\u8272\uFF08\u4F7F\u5176\u4F11\u6B62\uFF0C\u5E76\u4ECE\u5361\u7EC4\u68C0\u7D22 1 \u5F20\u540C\u8272\u6CD5\u672F\u5361\uFF09",
        ids,
        { op: "care_rest", sourceName: "\u5475\u62A4" }
      );
      break;
    }
    case "neutral_holiday_rain": {
      const ids = [];
      for (const pi of [0, 1]) {
        const pl = state.players[pi];
        for (const prog of pl.programs) {
          if (prog) ids.push(prog.uid);
        }
        if (pl.field) ids.push(pl.field.uid);
      }
      if (ids.length > 0) {
        state.pending = {
          kind: "select_program",
          player,
          prompt: "\u5047\u671F\u4E0E\u96E8\uFF1A\u9009\u62E9\u53CC\u65B9\u573A\u4E0A\u4EFB\u610F 1 \u5F20\u6CD5\u672F\u5361\uFF08\u8282\u76EE / \u573A\u5730\uFF09\u5E76\u5C06\u5176\u7834\u574F",
          candidates: ids,
          meta: { programOp: "destroy_spell", sourceName: "\u5047\u671F\u4E0E\u96E8" }
        };
      }
      break;
    }
    // ── 月城澪专属即兴法术 ──
    case "mio_desire": {
      loseAura(state, player, 500, "\u300C\u6E34\u6C42\u300D");
      if (state.phase === "ended") break;
      const candidates = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "instant" && d.id !== "mio_desire";
      }).map((c) => c.uid);
      if (candidates.length === 0) {
        addLog(state, `\u300C\u6E34\u6C42\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u300C\u6E34\u6C42\u300D\u4EE5\u5916\u7684\u5373\u5174\u6CD5\u672F\u5361`, "system");
        break;
      }
      state.pending = {
        kind: "select_deck",
        player,
        prompt: "\u6E34\u6C42\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u300C\u6E34\u6C42\u300D\u4EE5\u5916\u7684\u5373\u5174\u6CD5\u672F\u5361\uFF08\u590D\u5236 2 \u5F20\u52A0\u5165\u624B\u724C\uFF0C\u539F\u5361\u7559\u5728\u5361\u7EC4\uFF09",
        candidates,
        meta: {
          sourceName: "\u6E34\u6C42",
          searchInstantSpell: true,
          excludeCardId: "mio_desire",
          copyToHand: 2,
          keepInDeck: true
        }
      };
      break;
    }
    case "mio_sunset_longing": {
      loseAura(state, player, 500, "\u300C\u61A7\u61AC\u5915\u9633\u300D");
      if (isEnded(state)) break;
      loseAura(state, other(player), 600, "\u300C\u61A7\u61AC\u5915\u9633\u300D");
      if (isEnded(state)) break;
      if (isCriticalAura(p.aura, MAX_AURA)) {
        addLog(
          state,
          `\u300C\u61A7\u61AC\u5915\u9633\u300D\uFF1A\u5782\u5371\u751F\u6548\uFF08\u5DF1\u65B9\u6C14\u573A ${p.aura} \uFF1C \u4E0A\u9650\u7684\u4E00\u534A ${MAX_AURA / 2}\uFF09\uFF0C\u989D\u5916\u6263\u9664\u5BF9\u65B9 600 \u70B9\u6C14\u573A`,
          "effect"
        );
        loseAura(state, other(player), 600, "\u300C\u61A7\u61AC\u5915\u9633\u300D\u7684\u5782\u5371\u6548\u679C");
      }
      break;
    }
    case "mio_stage_tide": {
      const progs = p.programs.filter((c) => c !== null);
      if (progs.length === 0) {
        addLog(state, `\u300C\u821E\u53F0\u6F6E\u6C50\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u8282\u76EE\u6CD5\u672F`, "system");
        break;
      }
      for (const prog of progs) prog.tideCounters = (prog.tideCounters ?? 0) + 1;
      addLog(
        state,
        `\u300C\u821E\u53F0\u6F6E\u6C50\u300D\uFF1A\u4E3A\u5DF1\u65B9\u573A\u4E0A ${progs.length} \u4E2A\u8282\u76EE\u6CD5\u672F\u5404\u6DFB\u52A0 1 \u70B9\u6F6E\u6C50\u6307\u793A\u7269\uFF08${progs.map((c) => `\u300C${CARD_MAP[c.cardId]?.name ?? "\u8282\u76EE"}\u300D${c.tideCounters ?? 0} \u70B9`).join("\u3001")}\uFF09`,
        "effect"
      );
      break;
    }
    case "mio_true_curtain": {
      const before = p.aura;
      const paid = Math.max(0, before - 100);
      if (paid > 0) {
        p.aura = 100;
        addLog(state, `\u300C\u771F\u6B63\u7684\u8C22\u5E55\u300D\uFF1A\u5C06\u5DF1\u65B9\u6C14\u573A\u652F\u4ED8\u81F3 100 \u70B9\uFF08\u652F\u4ED8 ${paid} \u70B9\uFF0C${before} \u2192 100\uFF09`, "effect");
      } else {
        addLog(state, `\u300C\u771F\u6B63\u7684\u8C22\u5E55\u300D\uFF1A\u5DF1\u65B9\u6C14\u573A\u4E0D\u9AD8\u4E8E 100 \u70B9\uFF0C\u65E0\u9700\u652F\u4ED8`, "effect");
      }
      const progs = p.programs.filter((c) => c !== null);
      const times = Math.floor(paid / 200);
      if (times > 0) {
        if (progs.length > 0) {
          for (let i = 0; i < times; i += 1) {
            const target = progs[Math.floor(rand(state) * progs.length)];
            target.tideCounters = (target.tideCounters ?? 0) + 1;
          }
          addLog(
            state,
            `\u300C\u771F\u6B63\u7684\u8C22\u5E55\u300D\uFF1A\u6BCF\u5931\u53BB 200 \u70B9\u6C14\u573A\u6DFB\u52A0 1 \u6B21\u6F6E\u6C50\u6307\u793A\u7269\uFF0C\u5171 ${times} \u6B21\u968F\u673A\u5206\u914D\u5230\u5DF1\u65B9\u8282\u76EE\u6CD5\u672F\uFF08${progs.map((c) => `\u300C${CARD_MAP[c.cardId]?.name ?? "\u8282\u76EE"}\u300D${c.tideCounters ?? 0} \u70B9`).join("\u3001")}\uFF09`,
            "effect"
          );
        } else {
          addLog(state, `\u300C\u771F\u6B63\u7684\u8C22\u5E55\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u8282\u76EE\u6CD5\u672F\uFF0C\u672A\u80FD\u6DFB\u52A0\u6F6E\u6C50\u6307\u793A\u7269`, "system");
        }
      }
      if (paid > 0) {
        const own = unitsOf(state, player);
        for (const u of own) grantUnitStats(state, u, paid, 0);
        if (own.length > 0) {
          addLog(state, `\u300C\u771F\u6B63\u7684\u8C22\u5E55\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u6240\u6709\u89D2\u8272\u83B7\u5F97 +${paid} \u821E\u53F0\u80FD\u529B`, "effect");
        }
      }
      break;
    }
    // ── 桐生茜专属即兴法术 ──
    case "akane_memory_moonlight": {
      const opened = openDiscoverAkane(state, player, "akaneBlueInstant", "\u56DE\u5FC6\u7684\u6708\u5149");
      if (!opened) addLog(state, `\u300C\u56DE\u5FC6\u7684\u6708\u5149\u300D\uFF1A\u6CA1\u6709\u53EF\u53D1\u73B0\u7684\u5373\u5174\u6CD5\u672F\u5361`, "system");
      break;
    }
    case "akane_old_tales_sea": {
      const opened = openDiscoverAkane(state, player, "akaneUsedInstant", "\u65E7\u4E8B\u4E0E\u6D77\u98CE");
      if (!opened) addLog(state, `\u300C\u65E7\u4E8B\u4E0E\u6D77\u98CE\u300D\uFF1A\u672C\u5C40\u5BF9\u6218\u4E2D\u5C1A\u672A\u4F7F\u7528\u8FC7\u5176\u4ED6\u5373\u5174\u6CD5\u672F`, "system");
      break;
    }
    case "akane_celebration_solace": {
      addAuraUncapped(state, player, 2e3, "\u300C\u5E86\u8D3A\u4E0E\u6170\u85C9\u300D");
      p.griefCount = (p.griefCount ?? 0) + 1;
      addLog(
        state,
        `\u300C\u5E86\u8D3A\u4E0E\u6170\u85C9\u300D\uFF1A\u6B64\u540E\u6BCF\u4E2A\u5DF1\u65B9\u56DE\u5408\u5F00\u59CB\u65F6\u81EA\u8EAB\u5931\u53BB 500 \u70B9\u6C14\u573A\uFF08\u5F53\u524D ${p.griefCount} \u4EFD\uFF09`,
        "effect"
      );
      break;
    }
    case "akane_midnight_overtime": {
      loseAura(state, player, 500, "\u300C\u6DF1\u591C\u52A0\u73ED\u300D");
      if (state.phase === "ended") break;
      const spells = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== "character";
      });
      if (spells.length === 0) {
        addLog(state, `\u300C\u6DF1\u591C\u52A0\u73ED\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u6CD5\u672F\u5361`, "system");
        break;
      }
      const chosen = spells[Math.floor(rand(state) * spells.length)];
      const di = p.deck.findIndex((c) => c.uid === chosen.uid);
      if (di >= 0) p.deck.splice(di, 1);
      addCardToHand(state, player, chosen);
      addCardToHand(state, player, { uid: `c${state.nextUid++}`, cardId: chosen.cardId, owner: player });
      addLog(
        state,
        `\u300C\u6DF1\u591C\u52A0\u73ED\u300D\uFF1A\u652F\u4ED8 500 \u70B9\u6C14\u573A\uFF0C\u62BD 1 \u5F20\u6CD5\u672F\u5361\u300C${CARD_MAP[chosen.cardId]?.name ?? "\u6CD5\u672F\u5361"}\u300D\u5E76\u83B7\u5F97\u5176 1 \u5F20\u590D\u5236`,
        "effect"
      );
      break;
    }
    case "neutral_hot_coffee": {
      healHero(state, player, 500, "\u300C\u70ED\u7F50\u5496\u5561\u300D");
      if (state.phase === "ended") break;
      addLog(state, "\u300C\u70ED\u7F50\u5496\u5561\u300D\uFF1A\u62BD 1 \u5F20\u724C", "effect");
      drawOne(state, player);
      break;
    }
    case "neutral_night_store": {
      state.pending = {
        kind: "select_option",
        player,
        prompt: "\u6DF1\u591C\u4FBF\u5229\u5E97\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C",
        candidates: ["heal", "loot"],
        meta: {
          optionGroup: "night_store",
          sourceName: "\u6DF1\u591C\u4FBF\u5229\u5E97",
          optionLabels: {
            heal: "\u56DE\u590D 1000 \u70B9\u6C14\u573A",
            loot: "\u62BD 2 \u5F20\u724C\u5E76\u5F03\u7F6E 1 \u5F20\u624B\u724C"
          },
          optionNotes: {
            heal: "\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D 1000 \u70B9\u6C14\u573A\uFF08\u4E0D\u8D85\u8FC7\u4E0A\u9650 8000\uFF09",
            loot: "\u5148\u62BD 2 \u5F20\u724C\uFF0C\u7136\u540E\u4ECE\u624B\u724C\u9009\u62E9 1 \u5F20\u5F03\u7F6E\u8FDB\u5165\u540E\u53F0"
          }
        }
      };
      break;
    }
    case "neutral_song_request": {
      const opened = openDiscoverNeutralSpell(state, player, "\u73B0\u573A\u70B9\u6B4C");
      if (!opened) addLog(state, `\u300C\u73B0\u573A\u70B9\u6B4C\u300D\uFF1A\u6CA1\u6709\u53EF\u53D1\u73B0\u7684\u4E2D\u7ACB\u901A\u7528\u6CD5\u672F\u5361`, "system");
      break;
    }
    case "neutral_star_chorus": {
      const own = unitsOf(state, player);
      for (const u of own) {
        grantUnitStats(state, u, 300, 0, { temp: true });
        u.extraAttacks += 1;
      }
      addLog(
        state,
        `\u300C\u661F\u89C1\u5927\u5408\u5531\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A ${own.length} \u4E2A\u89D2\u8272\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +300\uFF0C\u5E76\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21`,
        "effect"
      );
      if (own.length >= 3 && state.phase !== "ended") {
        addLog(state, "\u300C\u661F\u89C1\u5927\u5408\u5531\u300D\uFF1A\u5DF1\u65B9\u89D2\u8272\u4E0D\u5C11\u4E8E 3 \u4E2A\uFF0C\u518D\u62BD 2 \u5F20\u724C", "effect");
        drawCards(state, player, 2);
      }
      break;
    }
    case "neutral_retire_order": {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, "\u6E05\u53F0\u6307\u4EE4\uFF1A\u9009\u62E9 1 \u4E2A\u8981\u76F4\u63A5\u9001\u5165\u540E\u53F0\u9000\u573A\u7684\u89D2\u8272\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09", ids, {
        op: "retire_unit_backstage"
      });
      break;
    }
    case "neutral_temp_exit": {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, "\u4E34\u65F6\u64A4\u573A\uFF1A\u9009\u62E9 1 \u4E2A\u8981\u5F39\u56DE\u624B\u724C\u7684\u89D2\u8272", ids, {
        op: "bounce_unit_hand"
      });
      break;
    }
    case "red_baton_touch": {
      const ids = unitsOf(state, player).filter((u) => u.marks > 0).map((u) => u.uid);
      setTargetPending(state, player, "\u5E94\u63F4\u4F20\u9012\uFF1A\u9009\u62E9\u8981\u79FB\u51FA 1 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272", ids, {
        op: "transfer_mark"
      });
      break;
    }
    case "red_counter_bloom": {
      setTargetPending(state, player, "\u8367\u5149\u82B1\u6D77\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u83B7\u5F97\u6807\u8BB0/\u6307\u793A\u7269\u5408\u8BA1 \xD7200 \u821E\u53F0\u80FD\u529B\u4E0E\u8FF7\u4EBA", unitsOf(state, player).map((u) => u.uid), {
        op: "bloom_charm_buff"
      });
      break;
    }
    case "yellow_sr_sac_heal":
    case "yellow_sr_sac_def": {
      const isHeal = cardId === "yellow_sr_sac_heal";
      setTargetPending(
        state,
        player,
        isHeal ? "\u6FC0\u6602\u5171\u9E23\uFF1A\u9009\u62E9\u5DF1\u65B9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u9001\u5165\u540E\u53F0\uFF0C\u6062\u590D\u5176\u539F\u672C\u821E\u53F0\u80FD\u529B\u7684\u70B9\u6570\u6C14\u573A" : "\u540C\u9891\u5171\u632F\uFF1A\u9009\u62E9\u5DF1\u65B9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u9001\u5165\u540E\u53F0\uFF0C\u63D0\u5347\u5DF1\u65B9\u89D2\u8272\u821E\u53F0\u7ECF\u9A8C",
        unitsOf(state, player).map((u) => u.uid),
        { op: isHeal ? "sac_heal_base" : "sac_def_base" }
      );
      break;
    }
    case "blue_rain_blade": {
      loseAura(state, other(player), 300, "\u300C\u51B7\u96E8\u950B\u5203\u300D\u7684\u6548\u679C\u4F24\u5BB3");
      break;
    }
    case "blue_frost_recoil": {
      loseAura(state, other(player), 400, "\u300C\u5BD2\u971C\u53CD\u9707\u300D\u7684\u6548\u679C\u4F24\u5BB3");
      if (!isEnded(state)) loseAura(state, player, 100, "\u300C\u5BD2\u971C\u53CD\u9707\u300D\u7684\u81EA\u8EAB\u4EE3\u4EF7");
      break;
    }
    case "blue_tide_siphon": {
      loseAura(state, other(player), 200, "\u300C\u6F6E\u606F\u56DE\u6D41\u300D\u7684\u6548\u679C\u4F24\u5BB3");
      if (!isEnded(state)) healHero(state, player, 200, "\u300C\u6F6E\u606F\u56DE\u6D41\u300D\u7684\u56DE\u590D");
      break;
    }
    case "blue_ripple_draw": {
      loseAura(state, other(player), 200, "\u300C\u6D9F\u6F2A\u4F59\u6CE2\u300D\u7684\u6548\u679C\u4F24\u5BB3");
      if (!isEnded(state)) drawOne(state, player);
      break;
    }
    case "neutral_grant_clearflow": {
      const ids = [...unitsOf(state, player), ...unitsOf(state, other(player))].map((u) => u.uid);
      setTargetPending(state, player, "\u6F84\u97F3\u52A0\u6301\uFF1A\u9009\u62E9 1 \u4E2A\u8981\u83B7\u5F97\u300C\u6E05\u900F\u300D\u7684\u89D2\u8272", ids, { op: "grant_clearflow" });
      break;
    }
    case "neutral_destroy_max_atk":
    case "neutral_destroy_min_atk": {
      const isMax = cardId === "neutral_destroy_max_atk";
      const foes = unitsOf(state, other(player));
      if (foes.length === 0) break;
      let pickU = foes[0];
      for (const u of foes) {
        if (isMax ? atkOf(u) > atkOf(pickU) : atkOf(u) < atkOf(pickU)) pickU = u;
      }
      addLog(state, `\u300C${CARD_MAP[cardId]?.name ?? ""}\u300D\uFF1A\u7834\u574F\u5BF9\u65B9\u821E\u53F0\u80FD\u529B\u6700${isMax ? "\u9AD8" : "\u4F4E"}\u7684\u89D2\u8272\u300C${pickU.name}\u300D\uFF08${atkOf(pickU)}\uFF09`, "effect");
      destroyUnits(state, [pickU], "effect");
      break;
    }
    case "yellow_temp_troupe": {
      const summonOne = () => {
        if (findEmptySlot(p) < 0) return false;
        const t = summonToken(state, player, "token_sub", {
          atk: 1500,
          def: 500,
          name: "\u4F34\u821E\u66FF\u8EAB",
          keywords: ["haste"],
          text: "\u4E34\u65F6\u5355\u4F4D\uFF1A\u901F\u6F14\u3002\u5728\u4F60\u7684\u4E0B\u4E2A\u56DE\u5408\u7ED3\u675F\u65F6\u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09\u3002"
        });
        if (!t) return false;
        t.position = "attack";
        t.fixedPosition = false;
        t.tempLeaveAt = state.turnNumber + 2;
        addLog(state, `\u300C\u4E34\u65F6\u73ED\u5E95\u300D\uFF1A\u300C\u4F34\u821E\u66FF\u8EAB\u300D\uFF081500/500\uFF0C\u901F\u6F14\uFF09\u653B\u51FB\u8868\u793A\u767B\u573A`, "effect");
        return true;
      };
      summonOne();
      if (unitsOf(state, player).length === 1) {
        summonOne();
      }
      break;
    }
    case "blue_spell_pulse": {
      const pos = p.cardsPlayedThisTurn ?? 1;
      const opp = other(player);
      if (pos === 2 || pos === 3 || pos === 5) {
        addLog(state, `\u300C\u82CD\u84DD\u8109\u51B2\u300D\uFF1A\u672C\u56DE\u5408\u6253\u51FA\u7684\u7B2C ${pos} \u5F20\u724C\uFF08\u547D\u4E2D 2/3/5\uFF09\uFF0C\u51CF\u5C11\u5BF9\u65B9 500 \u70B9\u6C14\u573A\u5E76\u62BD 1 \u5F20\u724C`, "effect");
        loseAura(state, opp, 500, "\u300C\u82CD\u84DD\u8109\u51B2\u300D\u7684\u5F3A\u5316\u6548\u679C\u4F24\u5BB3");
        if (!isEnded(state)) drawOne(state, player);
      } else {
        loseAura(state, opp, 200, "\u300C\u82CD\u84DD\u8109\u51B2\u300D\u7684\u6548\u679C\u4F24\u5BB3");
      }
      break;
    }
    case "blue_arcane_burst": {
      const kinds = new Set(p.instantIdsThisTurn ?? []).size;
      const count = Math.max(1, kinds);
      const amount = 300 * count;
      addLog(state, `\u300C\u82CD\u84DD\u8F70\u9E23\u300D\uFF1A\u672C\u56DE\u5408\u4F7F\u7528\u4E86 ${count} \u79CD\u5373\u5174\u6CD5\u672F\uFF0C\u9020\u6210 ${amount} \u70B9\u6548\u679C\u4F24\u5BB3\uFF01`, "effect");
      loseAura(state, other(player), amount, "\u300C\u82CD\u84DD\u8F70\u9E23\u300D\u7684\u8FDE\u9501\u6548\u679C\u4F24\u5BB3");
      break;
    }
    case "purple_backstage_offer": {
      state.pending = {
        kind: "select_backstage_spell",
        player,
        prompt: "\u5E55\u540E\u732E\u796D\uFF1A\u9009\u62E9\u540E\u53F0\u4E2D 1 \u5F20\u5361\u4ECE\u6E38\u620F\u4E2D\u9664\u5916\uFF08\u968F\u540E\u62BD 1 \u5F20\u724C\u5E76\u56DE\u590D 500 \u6C14\u573A\uFF09",
        candidates: p.backstage.map((c) => c.uid),
        meta: { banishThenDraw: true, sourceName: "\u5E55\u540E\u732E\u796D" }
      };
      break;
    }
    case "purple_stage_burial": {
      const ids = p.deck.filter((c) => CARD_MAP[c.cardId]?.type === "character").map((c) => c.uid);
      state.pending = {
        kind: "select_deck",
        player,
        prompt: "\u5E55\u540E\u5E03\u7F6E\uFF1A\u9009\u62E9\u5361\u7EC4\u4E2D 1 \u5F20\u89D2\u8272\u5361\u76F4\u63A5\u9001\u5165\u540E\u53F0\uFF08\u968F\u540E\u62BD 1 \u5F20\u724C\uFF09",
        candidates: ids,
        meta: { searchType: "character", toBackstage: true, sourceName: "\u5E55\u540E\u5E03\u7F6E" }
      };
      break;
    }
    case "purple_revive_encore": {
      loseAura(state, player, 500, "\u300C\u8FD4\u573A\u5B89\u53EF\u300D\u652F\u4ED8\u4EE3\u4EF7");
      if (isEnded(state)) break;
      const ids = p.backstage.filter((c) => CARD_MAP[c.cardId]?.type === "character" && !CARD_MAP[c.cardId]?.key).map((c) => c.uid);
      if (ids.length === 0 || findEmptySlot(p) < 0) break;
      state.pending = {
        kind: "select_backstage_character",
        player,
        prompt: "\u8FD4\u573A\u5B89\u53EF\uFF1A\u9009\u62E9 1 \u5F20\u540E\u53F0\u975E KEY \u89D2\u8272\u5361\u4EE5\u5B88\u5907\u8868\u793A\u7279\u6B8A\u767B\u573A",
        candidates: ids,
        meta: { specialSummon: true, sourceName: "\u8FD4\u573A\u5B89\u53EF" }
      };
      break;
    }
    default:
      break;
  }
}
function locateActivateSource(state, sourceUid) {
  for (const pi of [0, 1]) {
    const p = state.players[pi];
    for (const prog of p.programs) {
      if (prog && prog.uid === sourceUid) {
        return { player: pi, cardId: prog.cardId, usedTurn: prog.usedTurn, dormantUntilTurn: prog.dormantUntilTurn };
      }
    }
    if (p.field && p.field.uid === sourceUid) {
      return { player: pi, cardId: p.field.cardId, usedTurn: p.field.usedTurn, dormantUntilTurn: p.field.dormantUntilTurn };
    }
    for (const unit of unitsOf(state, pi)) {
      if (unit.uid === sourceUid) {
        return {
          player: pi,
          cardId: unit.cardId,
          usedTurn: unit.activateUsedTurn ?? 0,
          dormantUntilTurn: unit.dormantUntilTurn
        };
      }
    }
  }
  return null;
}
function getActivateError(state, sourceUid) {
  const base = baseActionError(state);
  if (base) return base;
  const active = state.active;
  const src = locateActivateSource(state, sourceUid);
  if (!src) return "\u627E\u4E0D\u5230\u8981\u53D1\u52A8\u7684\u5361\u724C";
  if (src.player !== active && src.cardId !== "purple_mystery_duel_stage") return "\u53EA\u80FD\u53D1\u52A8\u81EA\u5DF1\u7684\u5361\u724C\u6548\u679C";
  const def = CARD_MAP[src.cardId];
  if (!def?.activate) return "\u8FD9\u5F20\u5361\u6CA1\u6709\u300C\u53D1\u52A8\u300D\u6548\u679C";
  if (src.usedTurn === state.turnNumber) return "\u8FD9\u5F20\u5361\u7684\u53D1\u52A8\u6548\u679C\u672C\u56DE\u5408\u5DF2\u7ECF\u4F7F\u7528\u8FC7\u4E86";
  if (src.dormantUntilTurn !== void 0 && state.turnNumber < src.dormantUntilTurn) {
    const left = Math.max(1, Math.ceil((src.dormantUntilTurn - state.turnNumber) / 2));
    return `\u300C${def.name}\u300D\u5904\u4E8E\u4F11\u7720\u4E2D\uFF08\u8FD8\u9700\u51B7\u5374 ${left} \u4E2A\u5DF1\u65B9\u56DE\u5408\u624D\u80FD\u518D\u6B21\u53D1\u52A8\uFF09`;
  }
  const p = state.players[active];
  if (src.cardId === "rinne_thunder_echo") {
    if (!p.deck.some((c) => {
      const d = CARD_MAP[c.cardId];
      return !!d && d.type === "character" && d.color === "yellow";
    })) {
      return "\u5361\u7EC4\u4E2D\u6CA1\u6709\u9EC4\u8272\u89D2\u8272\u5361";
    }
  }
  if (src.cardId === "rinne_homecoming") {
    if (findEmptySlot(p) < 0) return "\u89D2\u8272\u4F4D\u5DF2\u6EE1\uFF0C\u65E0\u6CD5\u521B\u5EFA\u66FF\u8EAB";
  }
  if (src.cardId === "rinne_flash_thunder") {
    if (!unitsOf(state, active).some((u) => isResting(state, u))) return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u4F11\u6B62\u4E2D\u7684\u89D2\u8272";
  }
  if (src.cardId === "neutral_mist_arc") {
    if (!unitsOf(state, active).some((u) => isResting(state, u))) return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u4F11\u6B62\u4E2D\u7684\u89D2\u8272";
  }
  if (src.cardId === "neutral_hazy_heartbeat") {
    const dmg = countRestingAll(state) * 200 + (state.players[0].fog + state.players[1].fog) * 100;
    if (dmg <= 0) return "\u573A\u4E0A\u6CA1\u6709\u4F11\u6B62\u89D2\u8272\u6216\u96FE\u6C14\u6307\u793A\u7269";
  }
  if (src.cardId === "nagisa_turn_light") {
    const friendly = unitsOf(state, active);
    const canAdd = friendly.some((u) => u.marks < maxMarksOf(u.cardId));
    const canRemove = friendly.some((u) => u.marks >= 1);
    if (!canAdd && !canRemove) return "\u6CA1\u6709\u53EF\u4EE5\u653E\u7F6E\u6216\u6458\u9664\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272";
  }
  if (src.cardId === "nagisa_moon_reflection") {
    if (!state.players[active].programs.some((c) => c !== null)) return "\u81EA\u5DF1\u573A\u4E0A\u6CA1\u6709\u8282\u76EE\u6CD5\u672F";
  }
  if (src.cardId === "neutral_sea_fog") {
    if (unitsOf(state, active).length === 0) return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u53EF\u4EE5\u9000\u573A\u7684\u89D2\u8272";
  }
  if (src.cardId === "neutral_current_ionize") {
    if (unitsOf(state, active).length === 0) return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u53EF\u4EE5\u4F11\u6B62\u7684\u89D2\u8272";
  }
  if (src.cardId === "mio_moon_shadow") {
    if (p.aura <= 100) return "\u6C14\u573A\u4E0D\u8DB3\uFF08\u81F3\u5C11\u9700\u8981\u591A\u4E8E 100 \u70B9\u624D\u80FD\u652F\u4ED8\uFF09";
  }
  if (src.cardId === "mio_lake_fairy") {
    if (discoverBlueSpellPool().length === 0) return "\u6CA1\u6709\u53EF\u53D1\u73B0\u7684\u84DD\u8272\u6CD5\u672F\u5361";
  }
  if (src.cardId === "akane_opening_curtain") {
    const p2 = state.players[active];
    if (!p2.deck.some((c) => CARD_MAP[c.cardId]?.type === "instant")) return "\u5361\u7EC4\u4E2D\u6CA1\u6709\u5373\u5174\u6CD5\u672F\u5361";
  }
  if (src.cardId === "akane_hype_peak") {
    const prog = state.players[active].programs.find((c) => c && c.uid === sourceUid);
    if ((prog?.hypeStep ?? 500) <= 200) return "\u300C\u70ED\u8C03\u9AD8\u6F6E\u300D\u7684\u52A0\u6210\u6761\u4EF6\u5DF2\u964D\u81F3\u6700\u4F4E\uFF08200 \u70B9\uFF09";
  }
  if (src.cardId === "neutral_composer_kanade") {
    if (!unitsOf(state, active).some((u) => isResting(state, u) && u.cardId !== "rinne_homecoming")) {
      return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u53EF\u89E3\u9664\u4F11\u6B62\u7684\u89D2\u8272";
    }
  }
  if (src.cardId === "red_maestro_rio") {
    if (!unitsOf(state, active).some((u) => u.marks > 0)) return "\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u5E26\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272";
  }
  if (src.cardId === "yellow_overdrive_queen") {
    if (unitsOf(state, active).length < 2) return "\u5DF1\u65B9\u573A\u4E0A\u9700\u8981\u9664\u8FD9\u5F20\u5361\u4EE5\u5916\u7684\u81F3\u5C11 1 \u4E2A\u89D2\u8272\u4F5C\u4E3A\u4EE3\u4EF7";
  }
  return null;
}
function handleActivate(state, action) {
  const err2 = getActivateError(state, action.sourceUid);
  if (err2) return err2;
  const active = state.active;
  const p = state.players[active];
  const src = locateActivateSource(state, action.sourceUid);
  const cardName = CARD_MAP[src.cardId]?.name ?? "\u5361\u724C";
  const variableDormant = !!CARD_MAP[src.cardId]?.dormantX;
  const dormantTurns = CARD_MAP[src.cardId]?.dormant ?? 0;
  const dormantUntil = state.turnNumber + dormantTurns * 2 + 2;
  for (const prog of p.programs) {
    if (prog && prog.uid === action.sourceUid) {
      prog.usedTurn = state.turnNumber;
      if (variableDormant) prog.dormantChargeTurn = state.turnNumber;
      else prog.dormantUntilTurn = dormantUntil;
    }
  }
  for (const pi of [0, 1]) {
    const f = state.players[pi].field;
    if (f && f.uid === action.sourceUid) {
      f.usedTurn = state.turnNumber;
      f.dormantUntilTurn = f.cardId === "purple_mystery_duel_stage" ? void 0 : dormantUntil;
    }
  }
  for (const unit of unitsOf(state, active)) {
    if (unit.uid === action.sourceUid) {
      unit.activateUsedTurn = state.turnNumber;
      unit.dormantUntilTurn = dormantUntil;
    }
  }
  addLog(state, `\u53D1\u52A8\u300C${cardName}\u300D\u7684\u300C\u53D1\u52A8\u300D\u6548\u679C`, "effect");
  if (src.cardId === "purple_mystery_duel_stage") {
    const roll = Math.floor(rand(state) * 6) + 1;
    if (roll <= 2) {
      addLog(state, `\u573A\u5730\u300C\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0\u300D\uFF1A\u63B7\u51FA ${roll} \u70B9\uFF081\u20132\uFF09\uFF0C\u53D1\u52A8\u65B9\u5931\u53BB 1000 \u70B9\u6C14\u573A`, "effect");
      loseAura(state, active, 1e3, "\u300C\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0\u300D\u9AB0\u5B50\u6548\u679C");
    } else if (roll <= 4) {
      addLog(state, `\u573A\u5730\u300C\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0\u300D\uFF1A\u63B7\u51FA ${roll} \u70B9\uFF083\u20134\uFF09\uFF0C\u53CC\u65B9\u5076\u50CF\u5404\u5931\u53BB 600 \u70B9\u6C14\u573A`, "effect");
      loseAura(state, 0, 600, "\u300C\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0\u300D\u9AB0\u5B50\u6548\u679C");
      if (!isEnded(state)) loseAura(state, 1, 600, "\u300C\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0\u300D\u9AB0\u5B50\u6548\u679C");
    } else {
      addLog(state, `\u573A\u5730\u300C\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0\u300D\uFF1A\u63B7\u51FA ${roll} \u70B9\uFF085\u20136\uFF09\uFF0C\u53D1\u52A8\u65B9\u7684\u5BF9\u624B\u5931\u53BB 1500 \u70B9\u6C14\u573A`, "effect");
      loseAura(state, other(active), 1500, "\u300C\u795E\u79D8\u5BF9\u51B3\u5F0F\u821E\u53F0\u300D\u9AB0\u5B50\u6548\u679C");
    }
  } else if (src.cardId === "rinne_thunder_echo") {
    const candidates = p.deck.filter((c) => {
      const d = CARD_MAP[c.cardId];
      return !!d && d.type === "character" && d.color === "yellow";
    }).map((c) => c.uid);
    if (candidates.length === 0) {
      addLog(state, `\u300C\u96F7\u9E23\u4F59\u97F5\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u9EC4\u8272\u89D2\u8272\u5361`, "effect");
      return null;
    }
    state.pending = {
      kind: "select_deck",
      player: active,
      prompt: "\u96F7\u9E23\u4F59\u97F5\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u9EC4\u8272\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C",
      candidates,
      meta: {
        searchColor: "yellow",
        searchType: "character",
        sourceName: "\u96F7\u9E23\u4F59\u97F5",
        echoBuffPerResting: 200
      }
    };
  } else if (src.cardId === "rinne_homecoming") {
    const self = unitsOf(state, active).find((u) => u.uid === action.sourceUid);
    if (!self) return null;
    const atk = atkOf(self);
    const def = defOf(self);
    const token = summonToken(state, active, "token_copy", {
      atk,
      def,
      name: "\u66FF\u8EAB",
      keywords: ["flash", "spotlight"],
      text: `\u300C\u5F52\u5BB6-\u5929\u9699\u51DB\u97F3\u300D\u521B\u5EFA\u7684\u66FF\u8EAB\uFF1A\u805A\u5149\u3001\u5FEB\u95EA\uFF1B\u821E\u53F0\u80FD\u529B ${atk} / \u821E\u53F0\u7ECF\u9A8C ${def}\u3002`
    });
    if (token) {
      addLog(
        state,
        `\u300C\u5F52\u5BB6-\u5929\u9699\u51DB\u97F3\u300D\uFF1A\u521B\u5EFA\u62E5\u6709\u5FEB\u95EA\u548C\u805A\u5149\u7684\u66FF\u8EAB\uFF08${atk}/${def}\uFF0C\u4E0E\u81EA\u8EAB\u5F53\u524D\u6570\u503C\u76F8\u540C\uFF09`,
        "effect"
      );
    }
  } else if (src.cardId === "rinne_flash_thunder") {
    const resting = unitsOf(state, active).filter((u) => isResting(state, u)).length;
    const dmg = resting * 200;
    addLog(state, `\u300C\u4E00\u95EA\u96F7\u9E23-\u5929\u9699\u51DB\u97F3\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u4F11\u6B62\u89D2\u8272 ${resting} \u4E2A\uFF0C\u51CF\u5C11\u654C\u65B9\u5076\u50CF ${dmg} \u70B9\u6C14\u573A`, "effect");
    loseAura(state, other(active), dmg, "\u300C\u4E00\u95EA\u96F7\u9E23-\u5929\u9699\u51DB\u97F3\u300D");
  } else if (src.cardId === "neutral_mist_arc") {
    const ids = unitsOf(state, active).filter((u) => isResting(state, u)).map((u) => u.uid);
    setTargetPending(state, active, "\u96FE\u95F4\u7535\u5F27\uFF1A\u9009\u62E9 1 \u4E2A\u4F11\u6B62\u4E2D\u7684\u53CB\u65B9\u89D2\u8272\u9001\u5165\u540E\u53F0", ids, {
      op: "arc_bounce",
      sourceName: "\u96FE\u95F4\u7535\u5F27"
    });
  } else if (src.cardId === "neutral_hazy_heartbeat") {
    const resting = countRestingAll(state);
    const fog = state.players[0].fog + state.players[1].fog;
    const dmg = resting * 200 + fog * 100;
    addLog(
      state,
      `\u300C\u6726\u80E7\u7684\u5FC3\u8DF3\u300D\uFF1A\u573A\u4E0A\u4F11\u6B62\u89D2\u8272 ${resting} \u4E2A \xD7 200 + \u573A\u4E0A\u96FE\u6C14\u6307\u793A\u7269\u5408\u8BA1 ${fog} \u5C42 \xD7 100 = \u51CF\u5C11\u654C\u65B9\u5076\u50CF ${dmg} \u70B9\u6C14\u573A`,
      "effect"
    );
    loseAura(state, other(active), dmg, "\u300C\u6726\u80E7\u7684\u5FC3\u8DF3\u300D");
  } else if (src.cardId === "nagisa_turn_light") {
    const friendly = unitsOf(state, active);
    const candidates = [];
    if (friendly.some((u) => u.marks < maxMarksOf(u.cardId))) candidates.push("add");
    if (friendly.some((u) => u.marks >= 1)) candidates.push("remove");
    state.pending = {
      kind: "select_turn_mode",
      player: active,
      prompt: "\u56DE\u8F6C\u5149\u6D41\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C",
      candidates,
      meta: { sourceUid: action.sourceUid, sourceName: "\u56DE\u8F6C\u5149\u6D41" }
    };
  } else if (src.cardId === "nagisa_moon_reflection") {
    const ids = state.players[active].programs.filter((c) => c !== null).map((c) => c.uid);
    state.pending = {
      kind: "select_program",
      player: active,
      prompt: "\u6620\u6708-\u548C\u6CC9\u6E1A\uFF1A\u9009\u62E9\u81EA\u5DF1\u573A\u4E0A 1 \u5F20\u8282\u76EE\u6CD5\u672F\uFF0C\u4E3A\u5176\u653E\u7F6E 1 \u679A\u559D\u5F69\u6307\u793A\u7269",
      candidates: ids,
      meta: { programOp: "program_counter", value: 1, sourceName: "\u6620\u6708-\u548C\u6CC9\u6E1A" }
    };
  } else if (src.cardId === "neutral_birds_fish") {
    state.pending = {
      kind: "select_bird_fish_mode",
      player: active,
      prompt: "\u98DE\u9E1F\u4E0E\u6E38\u9C7C\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\uFF08\u8FD8\u53EF\u9009\u62E9 2 \u6B21\uFF09",
      candidates: ["reduce", "gain"],
      meta: { remaining: 2, sourceName: "\u98DE\u9E1F\u4E0E\u6E38\u9C7C" }
    };
  } else if (src.cardId === "neutral_mood_barometer") {
    const roll = 1 + Math.floor(rand(state) * 6);
    addLog(state, `\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D\uFF1A\u629B\u63B7 6 \u9762\u9AB0\u5B50 \u2192 ${roll} \u70B9`, "effect");
    switch (roll) {
      case 1:
        loseAura(state, active, 500, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D");
        break;
      case 2:
        addLog(state, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D\uFF1A\u5BF9\u624B\u62BD 1 \u5F20\u724C", "effect");
        drawOne(state, other(active));
        break;
      case 3: {
        const own = unitsOf(state, active);
        if (own.length === 0) {
          addLog(state, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u6CA1\u6709\u89D2\u8272\uFF0C\u9000\u573A\u6548\u679C\u4E0D\u5904\u7406", "system");
        } else {
          const chosen = own[Math.floor(rand(state) * own.length)];
          const loc = findUnit(state, chosen.uid);
          if (loc) retireUnitFromField(state, loc, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D");
        }
        break;
      }
      case 4: {
        const foe = unitsOf(state, other(active));
        if (foe.length === 0) {
          addLog(state, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D\uFF1A\u654C\u65B9\u573A\u4E0A\u6CA1\u6709\u89D2\u8272\uFF0C\u9000\u573A\u6548\u679C\u4E0D\u5904\u7406", "system");
        } else {
          const chosen = foe[Math.floor(rand(state) * foe.length)];
          const loc = findUnit(state, chosen.uid);
          if (loc) retireUnitFromField(state, loc, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D");
        }
        break;
      }
      case 5:
        addLog(state, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D\uFF1A\u81EA\u5DF1\u62BD 1 \u5F20\u724C", "effect");
        drawOne(state, active);
        break;
      case 6:
        healHero(state, active, 500, "\u300C\u5FC3\u60C5\u6674\u96E8\u8868\u300D");
        break;
      default:
        break;
    }
  } else if (src.cardId === "neutral_sea_fog") {
    const ids = unitsOf(state, active).map((u) => u.uid);
    setTargetPending(
      state,
      active,
      "\u6D77\u96FE\uFF1A\u9009\u62E9\u5DF1\u65B9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u9000\u573A\uFF08\u968F\u540E\u9009\u62E9\u83B7\u5F97\u559D\u5F69\u6307\u793A\u7269\u6216\u4E3A\u5BF9\u65B9\u6DFB\u52A0\u96FE\u6C14\uFF09",
      ids,
      { op: "sea_fog_retire", sourceUid: action.sourceUid, sourceName: "\u6D77\u96FE" }
    );
  } else if (src.cardId === "neutral_current_ionize") {
    const ids = unitsOf(state, active).map((u) => u.uid);
    setTargetPending(
      state,
      active,
      "\u6D0B\u6D41\u7535\u79BB\uFF1A\u9009\u62E9\u5DF1\u65B9\u573A\u4E0A 1 \u4E2A\u89D2\u8272\u4F11\u6B62\uFF08\u968F\u540E\u6309\u5DF1\u65B9\u573A\u4E0A\u4F11\u6B62\u89D2\u8272\u6570\u91CF\u9009\u62E9\u6548\u679C\uFF09",
      ids,
      { op: "ionize_rest", sourceUid: action.sourceUid, sourceName: "\u6D0B\u6D41\u7535\u79BB" }
    );
  } else if (src.cardId === "neutral_dawn_fog_moon_rain") {
    p.extraSummonsLeft = (p.extraSummonsLeft ?? 0) + 2;
    addLog(state, "\u300C\u5929\u660E\u96FE\u6708\u96E8\u300D\uFF1A\u8FD9\u4E2A\u56DE\u5408\u53EF\u4EE5\u989D\u5916\u8FDB\u884C 2 \u6B21\u89D2\u8272\u767B\u573A", "effect");
  } else if (src.cardId === "mio_lake_fairy") {
    const opened = openDiscoverBlueSpell(state, active, "\u6E56\u4E2D\u4ED9\u5973-\u6708\u57CE\u6FAA");
    if (!opened) addLog(state, "\u300C\u6E56\u4E2D\u4ED9\u5973-\u6708\u57CE\u6FAA\u300D\uFF1A\u6CA1\u6709\u53EF\u53D1\u73B0\u7684\u84DD\u8272\u6CD5\u672F\u5361", "system");
  } else if (src.cardId === "mio_moon_shadow") {
    openMoonShadowPay(state, active, action.sourceUid, "\u5BF9\u5F71\u9080\u6708-\u6708\u57CE\u6FAA");
  } else if (src.cardId === "mio_deep_sea_palace") {
    p.instantCopyQueue = [...p.instantCopyQueue ?? [], 500];
    addLog(
      state,
      "\u300C\u6DF1\u6D77\u9C7C\u5BAB-\u6708\u57CE\u6FAA\u300D\uFF1A\u672C\u56DE\u5408\u4E0B\u6B21\u4F7F\u7528\u5373\u5174\u6CD5\u672F\u65F6\uFF0C\u652F\u4ED8 500 \u70B9\u6C14\u573A\uFF0C\u5C06\u5176 1 \u5F20\u590D\u5236\u52A0\u5165\u624B\u724C",
      "effect"
    );
  } else if (src.cardId === "akane_opening_curtain") {
    const candidates = p.deck.filter((c) => CARD_MAP[c.cardId]?.type === "instant").map((c) => c.uid);
    state.pending = {
      kind: "select_deck",
      player: active,
      prompt: "\u5F00\u5E55\u66F2-\u6850\u751F\u831C\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u5373\u5174\u6CD5\u672F\u5361\u7F6E\u5165\u624B\u724C\uFF08\u968F\u540E\u5C06\u5176 1 \u5F20\u590D\u5236\u6D17\u56DE\u5361\u7EC4\uFF09",
      candidates,
      meta: { searchInstantSpell: true, sourceName: "\u5F00\u5E55\u66F2-\u6850\u751F\u831C", copyShuffledBack: 1 }
    };
  } else if (src.cardId === "akane_hype_peak") {
    const prog = p.programs.find((c) => c && c.uid === action.sourceUid);
    if (prog) {
      prog.hypeStep = Math.max(200, (prog.hypeStep ?? 500) - 100);
      addLog(
        state,
        `\u8282\u76EE\u300C\u70ED\u8C03\u9AD8\u6F6E\u300D\uFF1A1 \u6548\u679C\u7684\u52A0\u7801\u6761\u4EF6\u964D\u81F3\u6BCF\u83B7\u5F97 ${prog.hypeStep} \u70B9\u5373\u989D\u5916 +200 \u70B9`,
        "effect"
      );
    }
  } else if (src.cardId === "akane_perfect_finale") {
    const self = unitsOf(state, active).find((u) => u.uid === action.sourceUid);
    if (!self) return null;
    const atk = atkOf(self);
    const dmg = Math.floor(atk / 1e3) * 100;
    const heal = Math.floor(atk / 500) * 100;
    addLog(
      state,
      `\u300C\u5B8C\u7F8E\u8C22\u5E55-\u6850\u751F\u831C\u300D\uFF1A\u5F53\u524D\u821E\u53F0\u80FD\u529B ${atk}\uFF0C\u51CF\u5C11\u5BF9\u65B9\u5076\u50CF ${dmg} \u70B9\u6C14\u573A\u3001\u4E3A\u5DF1\u65B9\u5076\u50CF\u56DE\u590D ${heal} \u70B9\u6C14\u573A\uFF08\u53EF\u8D85\u8FC7\u4E0A\u9650\uFF09`,
      "effect"
    );
    if (dmg > 0) loseAura(state, other(active), dmg, "\u300C\u5B8C\u7F8E\u8C22\u5E55-\u6850\u751F\u831C\u300D");
    if (!isEnded(state) && heal > 0) addAuraUncapped(state, active, heal, "\u300C\u5B8C\u7F8E\u8C22\u5E55-\u6850\u751F\u831C\u300D");
  } else if (src.cardId === "neutral_tide_rhythm") {
    const prog = p.programs.find((c) => c && c.uid === action.sourceUid);
    if (prog) {
      prog.tideCounters = (prog.tideCounters ?? 0) + 2;
      addLog(
        state,
        `\u8282\u76EE\u300C\u661F\u6F6E\u8282\u62CD\u300D\uFF1A\u4E3A\u8FD9\u5F20\u5361\u6DFB\u52A0 2 \u4E2A\u6F6E\u6C50\u6307\u793A\u7269\uFF08\u5F53\u524D ${prog.tideCounters} \u4E2A\uFF0C\u56DE\u5408\u5F00\u59CB\u65F6\u6BCF\u4E2A\u6062\u590D 100 \u70B9\u6C14\u573A\uFF09`,
        "effect"
      );
    }
  } else if (src.cardId === "neutral_composer_kanade") {
    const ids = unitsOf(state, active).filter((u) => isResting(state, u) && u.cardId !== "rinne_homecoming").map((u) => u.uid);
    setTargetPending(
      state,
      active,
      "\u7F16\u66F2\u5BB6\xB7\u594F\u592A\uFF1A\u9009\u62E9\u8981\u89E3\u9664\u4F11\u6B62\u5E76\u672C\u56DE\u5408 +200 \u821E\u53F0\u80FD\u529B\u7684\u89D2\u8272",
      ids,
      { op: "wake_buff" }
    );
  } else if (src.cardId === "red_maestro_rio") {
    const ids = unitsOf(state, active).filter((u) => u.marks > 0).map((u) => u.uid);
    setTargetPending(state, active, "\u6307\u6325\u5BB6\xB7\u68A8\u7EEA\uFF1A\u9009\u62E9\u6458\u9664 1 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272", ids, {
      op: "maestro_transfer"
    });
  } else if (src.cardId === "yellow_overdrive_queen") {
    const ids = unitsOf(state, active).filter((u) => u.uid !== action.sourceUid).map((u) => u.uid);
    setTargetPending(state, active, "\u8D85\u9891\u4E3B\u5531\xB7\u714C\uFF1A\u9009\u62E9\u9001\u5165\u540E\u53F0\u7684\u53E6 1 \u4E2A\u89D2\u8272\uFF08\u6362\u53D6\u672C\u56DE\u5408 +1500 \u4E0E\u989D\u5916\u653B\u51FB\uFF09", ids, {
      op: "queen_overdrive_sac",
      sourceUid: action.sourceUid
    });
  } else if (src.cardId === "neutral_star_conductor") {
    setTargetPending(
      state,
      active,
      "\u661F\u89C1\u6307\u6325\xB7\u6714\uFF1A\u9009\u62E9\u672C\u56DE\u5408 +600/+600 \u5E76\u62BD 1 \u5F20\u724C\u7684\u89D2\u8272",
      unitsOf(state, active).map((u) => u.uid),
      { op: "temp_buff", value: 600, drawAfter: 1 }
    );
  }
  return null;
}
function handleUseHeroSkill(state) {
  const err2 = getHeroSkillError(state);
  if (err2) return err2;
  const active = state.active;
  const p = state.players[active];
  const hero = HERO_MAP[p.heroId];
  p.heroSkillUsed = true;
  addLog(state, `\u300C${nameOf(state, active)}\u300D\u53D1\u52A8\u82F1\u96C4\u6280\u80FD\u300C${hero.skillName}\u300D`, "effect");
  switch (p.heroId) {
    case "hero_nagisa": {
      const ids = unitsOf(state, active).filter((u) => u.marks >= 1).map((u) => u.uid);
      setTargetPending(state, active, "\u62A5\u6069\u7684\u56DE\u793C\uFF1A\u9009\u62E9\u8981\u6458\u9664 1 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272", ids, {
        op: "izumi_skill",
        sourceName: "\u62A5\u6069\u7684\u56DE\u793C"
      });
      break;
    }
    case "hero_mio": {
      addLog(state, `\u300C${nameOf(state, active)}\u300D\u53D1\u52A8\u300C${hero.skillName}\u300D\uFF1A\u62BD 1 \u5F20\u724C`, "effect");
      drawOne(state, active);
      if (isEnded(state)) break;
      if (p.hand.length === 0) break;
      state.pending = {
        kind: "select_hand_discard",
        player: active,
        prompt: `\u300C${hero.skillName}\u300D\uFF1A\u9009\u62E9 1 \u5F20\u624B\u724C\u5F03\u7F6E\uFF08\u8FDB\u5165\u540E\u53F0\uFF09`,
        candidates: p.hand.map((c) => c.uid),
        meta: { sourceName: hero.skillName }
      };
      break;
    }
    case "hero_kihou": {
      addFog(state, other(active), 1, "\u300C\u96FE\u6C14\u5F25\u6F2B\u300D");
      break;
    }
    case "hero_akane": {
      state.pending = {
        kind: "select_akane_skill",
        player: active,
        prompt: "\u6289\u62E9\uFF1A\u9009\u62E9 1 \u9879\u2014\u2014\u81EA\u5DF1\u573A\u4E0A\u7684\u6240\u6709\u89D2\u8272\u83B7\u5F97 200 \u821E\u53F0\u80FD\u529B\uFF0C\u6216\u83B7\u5F97 200 \u821E\u53F0\u7ECF\u9A8C",
        candidates: ["atk", "def"],
        meta: { sourceName: "\u6289\u62E9" }
      };
      break;
    }
    default:
      break;
  }
  return null;
}
function applyPendingOp(state, player, target, op, meta) {
  const value = meta?.value ?? 1;
  switch (op) {
    case "add_mark": {
      addMarkToUnit(state, player, target);
      addLog(state, `\u4E3A\u300C${target.name}\u300D\u653E\u7F6E 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08${target.marks}/${maxMarksOf(target.cardId)}\uFF09`, "effect");
      if (meta?.drawIfTwo) {
        const hasTwo = unitsOf(state, player).some((u) => u.marks >= 2);
        if (hasTwo && state.phase !== "ended") {
          addLog(state, `\u300C\u53EF\u7231\u5BA3\u8A00\u300D\uFF1A\u573A\u4E0A\u5DF2\u6709 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
          drawOne(state, player);
        }
      }
      break;
    }
    case "temp_atk": {
      grantUnitStats(state, target, value, 0, { temp: true });
      addLog(state, `\u300C${target.name}\u300D\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +${value}\uFF08\u5F53\u524D ${atkOf(target)}\uFF09`, "effect");
      break;
    }
    case "extra_attack": {
      target.extraAttacks += value;
      addLog(
        state,
        `\u300C${target.name}\u300D\u672C\u56DE\u5408\u53EF\u989D\u5916\u653B\u51FB ${value} \u6B21\uFF08\u672C\u56DE\u5408\u6700\u591A ${1 + target.extraAttacks} \u6B21\uFF09`,
        "effect"
      );
      break;
    }
    case "temp_buff": {
      grantUnitStats(state, target, value, value, { temp: true });
      addLog(
        state,
        `\u300C${target.name}\u300D\u672C\u56DE\u5408 +${value}/+${value}\uFF08\u5F53\u524D ${atkOf(target)}/${defOf(target)}\uFF09`,
        "effect"
      );
      break;
    }
    case "wake_buff": {
      const prevUntil = target.disabledUntilTurn;
      target.disabledUntilTurn = 0;
      target.enteredTurn = Math.min(target.enteredTurn, state.turnNumber - 1);
      grantUnitStats(state, target, 200, 0, { temp: true });
      addLog(
        state,
        `\u300C\u7F16\u66F2\u5BB6\xB7\u594F\u592A\u300D\uFF1A\u89E3\u9664\u300C${target.name}\u300D\u7684\u4F11\u6B62\u72B6\u6001\uFF08\u539F\u51B7\u5374\u81F3 ${prevUntil}\uFF0C\u5F53\u524D\u56DE\u5408 ${state.turnNumber}\uFF09\uFF0C\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +200\uFF08\u5F53\u524D ${atkOf(target)}\uFF09`,
        "effect"
      );
      break;
    }
    case "bloom_charm_buff": {
      const markSum = unitsOf(state, player).reduce((sum, u) => sum + u.marks, 0);
      const counterSum = cheerCountersOf(state, player);
      const total = markSum + counterSum;
      const buff = total * 200;
      if (buff > 0) grantUnitStats(state, target, buff, 0, { temp: true });
      if (!target.keywords.includes("charm")) {
        target.keywords.push("charm");
        target.tempKeywords = [...target.tempKeywords ?? [], "charm"];
      }
      addLog(
        state,
        `\u300C\u8367\u5149\u82B1\u6D77\u300D\uFF1A\u300C${target.name}\u300D\u83B7\u5F97 (${markSum}+${counterSum}) \xD7 200 = ${buff} \u70B9\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B${target.keywords.includes("charm") ? "\u4E0E\u8FF7\u4EBA" : ""}`,
        "effect"
      );
      break;
    }
    case "sac_heal_base":
    case "sac_def_base": {
      const loc = findUnit(state, target.uid);
      if (!loc || loc.player !== player) break;
      const rawAtk = CARD_MAP[target.cardId]?.atk ?? target.baseAtk;
      const pl = state.players[loc.player];
      pl.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `\u9001\u5165\u540E\u53F0\uFF1AToken\u300C${target.name}\u300D\u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
      } else {
        pl.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `\u300C${target.name}\u300D\u88AB\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09\uFF0C\u539F\u672C\u821E\u53F0\u80FD\u529B ${rawAtk}`, "system");
      }
      if (op === "sac_heal_base") {
        healHero(state, player, rawAtk, `\u300C\u6FC0\u6602\u5171\u9E23\u300D\u6062\u590D\u6C14\u573A`);
      } else {
        const gain = Math.floor(rawAtk / 2);
        const remainUnits = unitsOf(state, player);
        for (const u of remainUnits) grantUnitStats(state, u, 0, gain);
        addLog(state, `\u300C\u540C\u9891\u5171\u632F\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A ${remainUnits.length} \u4E2A\u89D2\u8272\u821E\u53F0\u7ECF\u9A8C\u6C38\u4E45 +${gain}`, "effect");
      }
      break;
    }
    case "grant_clearflow": {
      if (!target.keywords.includes("clearflow")) target.keywords.push("clearflow");
      addLog(state, `\u300C\u6F84\u97F3\u52A0\u6301\u300D\uFF1A\u300C${target.name}\u300D\u83B7\u5F97\u300C\u6E05\u900F\u300D`, "effect");
      break;
    }
    case "retire_unit_backstage": {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `\u300C\u6E05\u53F0\u6307\u4EE4\u300D\uFF1A\u4E34\u65F6\u5355\u4F4D\u300C${target.name}\u300D\u76F4\u63A5\u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `\u300C\u6E05\u53F0\u6307\u4EE4\u300D\uFF1A\u300C${target.name}\u300D\u88AB\u76F4\u63A5\u9001\u5165\u540E\u53F0\u9000\u573A\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09`, "effect");
      }
      break;
    }
    case "bounce_unit_hand": {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `\u300C\u4E34\u65F6\u64A4\u573A\u300D\uFF1AToken\u300C${target.name}\u300D\u9000\u573A\u6D88\u5931\uFF08\u4E0D\u8FDB\u5165\u624B\u724C\uFF09`, "system");
      } else {
        addCardToHand(state, loc.player, { uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `\u300C\u4E34\u65F6\u64A4\u573A\u300D\uFF1A\u300C${target.name}\u300D\u88AB\u5F39\u56DE\u6301\u6709\u8005\u624B\u724C\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09`, "effect");
      }
      break;
    }
    case "transfer_mark": {
      const nextIds = unitsOf(state, player).filter((u) => u.uid !== target.uid && u.marks < maxMarksOf(u.cardId)).map((u) => u.uid);
      setTargetPending(state, player, "\u5E94\u63F4\u4F20\u9012\uFF1A\u9009\u62E9\u63A5\u6536 1 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272", nextIds, {
        op: "transfer_mark_dest",
        sourceUid: target.uid
      });
      break;
    }
    case "transfer_mark_dest": {
      const srcLoc = findUnit(state, meta?.sourceUid ?? "");
      if (srcLoc && srcLoc.unit.marks > 0) {
        srcLoc.unit.marks -= 1;
      }
      addMarkToUnit(state, player, target);
      const emptied = srcLoc ? srcLoc.unit.marks === 0 : false;
      addLog(
        state,
        `\u300C\u5E94\u63F4\u4F20\u9012\u300D\uFF1A\u5C06 1 \u679A\u559D\u5F69\u6807\u8BB0\u4F20\u9012\u7ED9\u300C${target.name}\u300D${emptied ? "\uFF0C\u539F\u89D2\u8272\u6807\u8BB0\u5F52\u96F6\uFF0C\u62BD 1 \u5F20\u724C" : ""}`,
        "effect"
      );
      if (emptied && state.phase !== "ended") drawOne(state, player);
      break;
    }
    case "maestro_transfer": {
      target.marks = Math.max(0, target.marks - 1);
      addLog(state, `\u300C\u6307\u6325\u5BB6\xB7\u68A8\u7EEA\u300D\uFF1A\u6458\u9664\u300C${target.name}\u300D\u7684 1 \u679A\u559D\u5F69\u6807\u8BB0`, "effect");
      const progs = state.players[player].programs.filter((c) => c !== null).map((c) => c.uid);
      if (progs.length > 0) {
        state.pending = {
          kind: "select_program",
          player,
          prompt: "\u6307\u6325\u5BB6\xB7\u68A8\u7EEA\uFF1A\u9009\u62E9\u63A5\u6536 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\u7684\u8282\u76EE\u6CD5\u672F",
          candidates: progs,
          meta: { programOp: "maestro_counter", value: 1, sourceName: "\u6307\u6325\u5BB6\xB7\u68A8\u7EEA" }
        };
      } else {
        addLog(state, "\u300C\u6307\u6325\u5BB6\xB7\u68A8\u7EEA\u300D\uFF1A\u573A\u4E0A\u6CA1\u6709\u8282\u76EE\u6CD5\u672F\uFF0C\u6539\u4E3A\u62BD 1 \u5F20\u724C", "effect");
        drawOne(state, player);
      }
      break;
    }
    case "queen_overdrive_sac": {
      const sacLoc = findUnit(state, target.uid);
      if (sacLoc) {
        const ownerP = state.players[sacLoc.player];
        ownerP.units[sacLoc.slot] = null;
        if (target.isToken) {
          addLog(state, `\u300C\u8D85\u9891\u4E3B\u5531\xB7\u714C\u300D\uFF1A\u4E34\u65F6\u5355\u4F4D\u300C${target.name}\u300D\u9000\u573A\u6210\u4E3A\u8D85\u9891\u80FD\u91CF`, "effect");
        } else {
          ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: sacLoc.player });
          addLog(state, `\u300C\u8D85\u9891\u4E3B\u5531\xB7\u714C\u300D\uFF1A\u300C${target.name}\u300D\u88AB\u9001\u5165\u540E\u53F0\u5316\u4E3A\u8D85\u9891\u80FD\u91CF\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09`, "effect");
        }
      }
      const queenLoc = meta?.sourceUid ? findUnit(state, meta.sourceUid) : void 0;
      if (queenLoc) {
        queenLoc.unit.extraAttacks += 1;
        grantUnitStats(state, queenLoc.unit, 1500, 0, { temp: true });
        addLog(state, `\u300C\u8D85\u9891\u4E3B\u5531\xB7\u714C\u300D\uFF1A\u821E\u53F0\u80FD\u529B\u672C\u56DE\u5408 +1500\uFF08\u5F53\u524D ${atkOf(queenLoc.unit)}\uFF09\uFF0C\u5E76\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21`, "effect");
      }
      break;
    }
    case "disable": {
      target.disabledUntilTurn = state.turnNumber + 2;
      addLog(
        state,
        `\u300C${target.name}\u300D\u88AB\u4F11\u6B62\uFF0C\u76F4\u5230\u300C${nameOf(state, player)}\u300D\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF08\u4E0D\u80FD\u653B\u51FB\u3001\u4E0D\u80FD\u5207\u6362\u8868\u793A\uFF09`,
        "effect"
      );
      if (meta?.drawIfAttack && target.position === "attack" && state.phase !== "ended") {
        addLog(state, `\u300C\u82CD\u8272\u89C6\u7EBF\u300D\uFF1A\u76EE\u6807\u4E3A\u653B\u51FB\u8868\u793A\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, player);
      }
      break;
    }
    case "destroy": {
      addLog(state, `\u6548\u679C\u7834\u574F\u300C${target.name}\u300D`, "effect");
      destroyUnits(state, [target], "effect");
      if (meta?.drawIfTwoDefense && state.phase !== "ended") {
        const defenseCount = unitsOf(state, player).filter((u) => u.position === "defense").length;
        if (defenseCount >= 2) {
          addLog(state, `\u300C\u6FAA\xB7\u51B7\u9759\u8C22\u5E55\u300D\uFF1A\u63A7\u5236 2 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
          drawOne(state, player);
        }
      }
      break;
    }
    // ── M2 新待选操作 ──
    case "temp_def": {
      grantUnitStats(state, target, 0, value, { temp: true });
      addLog(state, `\u300C${target.name}\u300D\u672C\u56DE\u5408\u821E\u53F0\u7ECF\u9A8C +${value}\uFF08\u5F53\u524D ${defOf(target)}\uFF09`, "effect");
      break;
    }
    case "mark_extra": {
      target.extraAttacks += 1;
      grantUnitStats(state, target, value, 0, { temp: true });
      addLog(
        state,
        `\u300C${target.name}\u300D\u672C\u56DE\u5408\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\uFF0C\u4E14\u821E\u53F0\u80FD\u529B +${value}\uFF08\u5F53\u524D ${atkOf(target)}\uFF09`,
        "effect"
      );
      break;
    }
    case "temp_atk_extra": {
      grantUnitStats(state, target, value, 0, { temp: true });
      target.extraAttacks += 1;
      addLog(
        state,
        `\u300C${target.name}\u300D\u672C\u56DE\u5408\u821E\u53F0\u80FD\u529B +${value}\uFF0C\u4E14\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21\uFF08\u5F53\u524D ${atkOf(target)}\uFF09`,
        "effect"
      );
      break;
    }
    case "extra_attack_haste": {
      target.extraAttacks += 1;
      let bonus = "";
      if (target.keywords.includes("haste")) {
        grantUnitStats(state, target, value, 0, { temp: true });
        bonus = `\uFF1B\u901F\u6F14\u52A0\u6210\u821E\u53F0\u80FD\u529B +${value}\uFF08\u5F53\u524D ${atkOf(target)}\uFF09`;
      }
      addLog(state, `\u300C${target.name}\u300D\u672C\u56DE\u5408\u53EF\u989D\u5916\u653B\u51FB 1 \u6B21${bonus}`, "effect");
      break;
    }
    case "backstage_draw": {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `\u300C${target.name}\u300DToken \u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `\u300C${target.name}\u300D\u88AB\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
      }
      break;
    }
    case "send_self_then_enemy": {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `\u300C\u5149\u96FE\u300D\uFF1A\u300C${target.name}\u300DToken \u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `\u300C\u5149\u96FE\u300D\uFF1A\u300C${target.name}\u300D\u88AB\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
      }
      if (state.phase === "ended") break;
      const enemies = unitsOf(state, other(loc.player)).map((u) => u.uid);
      setTargetPending(state, player, "\u5149\u96FE\uFF1A\u9009\u62E9\u8981\u9001\u5165\u540E\u53F0\u7684\u654C\u65B9\u89D2\u8272", enemies, {
        op: "send_enemy_backstage"
      });
      break;
    }
    case "send_enemy_backstage": {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `\u300C\u5149\u96FE\u300D\uFF1A\u300C${target.name}\u300DToken \u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `\u300C\u5149\u96FE\u300D\uFF1A\u300C${target.name}\u300D\u88AB\u9001\u5165\u5176\u6301\u6709\u8005\u7684\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
      }
      break;
    }
    case "bounce_enemy_draw": {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      ownerP.units[loc.slot] = null;
      if (target.isToken) {
        addLog(state, `\u300C${target.name}\u300DToken \u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
      } else {
        ownerP.backstage.push({ uid: target.uid, cardId: target.cardId, owner: loc.player });
        addLog(state, `\u300C${target.name}\u300D\u88AB\u9000\u56DE\u6301\u6709\u8005\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
      }
      break;
    }
    case "make_token_copy": {
      const atk = atkOf(target);
      const def = defOf(target);
      addLog(state, `\u300C\u53CC\u751F\u66FF\u8EAB\u300D\u590D\u5236\u300C${target.name}\u300D\u7684\u5F53\u524D\u6570\u503C\uFF08${atk}/${def}\uFF09`, "effect");
      summonToken(state, player, "token_copy", {
        atk,
        def,
        name: "\u66FF\u8EAB",
        text: `\u590D\u5236\u300C${target.name}\u300D\u7684\u5F53\u524D\u821E\u53F0\u80FD\u529B\u4E0E\u821E\u53F0\u7ECF\u9A8C\uFF08${atk}/${def}\uFF09\uFF0C\u5B88\u5907\u8868\u793A\u767B\u573A\uFF0C\u65E0\u6548\u679C\u3002`
      });
      break;
    }
    case "rest_buff": {
      const wasResting = isResting(state, target);
      if (wasResting) {
        const atkGain = meta?.restAtk ?? 400;
        const defGain = meta?.restDef ?? 600;
        grantUnitStats(state, target, atkGain, defGain);
        addLog(
          state,
          `\u300C\u8BFE\u65E0\u5FE7\u300D\uFF1A\u300C${target.name}\u300D\u539F\u672C\u5DF2\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\uFF0C\u6539\u4E3A\u83B7\u5F97 +${atkGain}/+${defGain}\uFF08\u5F53\u524D ${atkOf(target)}/${defOf(target)}\uFF09`,
          "effect"
        );
      } else {
        target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
        const atkGain = value;
        const defGain = meta?.defValue ?? 300;
        grantUnitStats(state, target, atkGain, defGain);
        addLog(
          state,
          `\u300C\u8BFE\u65E0\u5FE7\u300D\uFF1A\u300C${target.name}\u300D\u8FDB\u5165\u4F11\u6B62\u72B6\u6001\uFF08\u76F4\u5230\u300C${nameOf(state, player)}\u300D\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF09\uFF0C\u5E76\u83B7\u5F97 +${atkGain}/+${defGain}\uFF08\u5F53\u524D ${atkOf(target)}/${defOf(target)}\uFF09`,
          "effect"
        );
      }
      break;
    }
    case "wakeup_rest": {
      target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
      grantUnitStats(state, target, 200, 200);
      addLog(
        state,
        `\u300C\u4E0D\u60F3\u8D77\u5E8A\u300D\uFF1A\u300C${target.name}\u300D\u8FDB\u5165\u4F11\u6B62\u72B6\u6001\uFF08\u76F4\u5230\u300C${nameOf(state, player)}\u300D\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF09\uFF0C\u5E76\u83B7\u5F97 +200/+200\uFF08\u5F53\u524D ${atkOf(target)}/${defOf(target)}\uFF09`,
        "effect"
      );
      const p = state.players[player];
      const sameColorChars = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type === "character" && d.color === target.color;
      });
      if (sameColorChars.length > 0) {
        const chosen = sameColorChars[Math.floor(rand(state) * sameColorChars.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        chosen.bonusAtk = (chosen.bonusAtk ?? 0) + 200;
        chosen.bonusDef = (chosen.bonusDef ?? 0) + 200;
        addCardToHand(state, player, chosen);
        addLog(
          state,
          `\u300C\u4E0D\u60F3\u8D77\u5E8A\u300D\uFF1A\u4ECE\u5361\u7EC4\u968F\u673A\u5C06\u540C\u8272\u89D2\u8272\u5361\u300C${CARD_MAP[chosen.cardId]?.name ?? "\u89D2\u8272\u5361"}\u300D\u52A0\u5165\u624B\u724C\uFF0C\u5E76\u4F7F\u5176\u83B7\u5F97 +200/+200`,
          "effect"
        );
      } else {
        addLog(state, `\u300C\u4E0D\u60F3\u8D77\u5E8A\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u4E0E\u300C${target.name}\u300D\u540C\u8272\u7684\u89D2\u8272\u5361`, "system");
      }
      break;
    }
    case "tea_haste": {
      if (!target.keywords.includes("haste")) target.keywords.push("haste");
      grantUnitStats(state, target, value, 0);
      addLog(
        state,
        `\u300C\u8BF7\u7528\u6E05\u8336\u300D\uFF1A\u300C${target.name}\u300D\u83B7\u5F97\u901F\u6F14\uFF0C\u821E\u53F0\u80FD\u529B +${value}\uFF08\u5F53\u524D ${atkOf(target)}\uFF09`,
        "effect"
      );
      break;
    }
    case "arc_bounce": {
      const loc = findUnit(state, target.uid);
      if (!loc) break;
      const ownerP = state.players[loc.player];
      const atk = atkOf(loc.unit);
      const def = defOf(loc.unit);
      ownerP.units[loc.slot] = null;
      if (loc.unit.isToken) {
        addLog(state, `\u300C\u96FE\u95F4\u7535\u5F27\u300D\uFF1A\u300C${loc.unit.name}\u300DToken \u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
      } else {
        ownerP.backstage.push({ uid: loc.unit.uid, cardId: loc.unit.cardId, owner: loc.player });
        addLog(state, `\u300C\u96FE\u95F4\u7535\u5F27\u300D\uFF1A\u300C${loc.unit.name}\u300D\u88AB\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09`, "system");
      }
      state.pending = {
        kind: "select_arc_mode",
        player,
        prompt: "\u96FE\u95F4\u7535\u5F27\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\u751F\u6548",
        candidates: ["token", "spell"],
        meta: { tokenAtk: atk, tokenDef: def, sourceName: "\u96FE\u95F4\u7535\u5F27" }
      };
      break;
    }
    case "izumi_skill": {
      target.marks = Math.max(0, target.marks - 1);
      addLog(
        state,
        `\u300C\u62A5\u6069\u7684\u56DE\u793C\u300D\uFF1A\u6458\u9664\u300C${target.name}\u300D\u7684 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08\u5269\u4F59 ${target.marks} \u679A\uFF09`,
        "effect"
      );
      state.pending = {
        kind: "select_nagisa_mode",
        player,
        prompt: "\u62A5\u6069\u7684\u56DE\u793C\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C",
        candidates: ["heal", "draw"],
        meta: { sourceName: "\u62A5\u6069\u7684\u56DE\u793C" }
      };
      break;
    }
    case "turn_add_mark": {
      const added = addMarkToUnit(state, player, target, 1);
      addLog(
        state,
        added > 0 ? `\u300C\u56DE\u8F6C\u5149\u6D41\u300D\uFF1A\u4E3A\u300C${target.name}\u300D\u6DFB\u52A0 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF08${target.marks}/${maxMarksOf(target.cardId)}\uFF09` : `\u300C\u56DE\u8F6C\u5149\u6D41\u300D\uFF1A\u300C${target.name}\u300D\u559D\u5F69\u6807\u8BB0\u5DF2\u8FBE\u4E0A\u9650`,
        "effect"
      );
      break;
    }
    case "turn_remove_mark": {
      target.marks = Math.max(0, target.marks - 1);
      const p = state.players[player];
      const prog = p.programs.find((c) => c && c.uid === meta?.sourceUid);
      if (prog) {
        prog.cheerCounters = (prog.cheerCounters ?? 0) + 1;
        addLog(
          state,
          `\u300C\u56DE\u8F6C\u5149\u6D41\u300D\uFF1A\u6458\u9664\u300C${target.name}\u300D\u7684 1 \u679A\u559D\u5F69\u6807\u8BB0\uFF0C\u4E3A\u81EA\u8EAB\u6DFB\u52A0 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF08\u5F53\u524D ${prog.cheerCounters} \u4E2A\uFF09`,
          "effect"
        );
      } else {
        addLog(state, `\u300C\u56DE\u8F6C\u5149\u6D41\u300D\uFF1A\u6458\u9664\u300C${target.name}\u300D\u7684 1 \u679A\u559D\u5F69\u6807\u8BB0`, "effect");
      }
      break;
    }
    case "care_rest": {
      target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
      addLog(
        state,
        `\u300C\u5475\u62A4\u300D\uFF1A\u300C${target.name}\u300D\u8FDB\u5165\u4F11\u6B62\u72B6\u6001\uFF08\u76F4\u5230\u4F60\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF09`,
        "effect"
      );
      const p = state.players[player];
      const spells = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== "character" && d.color === target.color;
      });
      if (spells.length > 0) {
        state.pending = {
          kind: "select_deck",
          player,
          prompt: `\u5475\u62A4\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9 1 \u5F20\u4E0E\u300C${target.name}\u300D\u76F8\u540C\u989C\u8272\u7684\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C`,
          candidates: spells.map((c) => c.uid),
          meta: { searchColor: target.color, searchSpell: true, sourceName: "\u5475\u62A4" }
        };
      } else {
        addLog(
          state,
          `\u300C\u5475\u62A4\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u4E0E\u300C${target.name}\u300D\u76F8\u540C\u989C\u8272\u7684\u6CD5\u672F\u5361`,
          "system"
        );
      }
      break;
    }
    case "sea_fog_retire": {
      const relay = CARD_MAP[target.cardId]?.relay ?? 0;
      const loc = findUnit(state, target.uid);
      if (loc) retireUnitFromField(state, loc, "\u300C\u6D77\u96FE\u300D");
      addLog(
        state,
        `\u300C\u6D77\u96FE\u300D\uFF1A\u300C${target.name}\u300D\u7684\u767B\u573A\u6240\u9700\u4EA4\u63A5\u6570\u4E3A ${relay}`,
        "effect"
      );
      if (relay > 0) {
        state.pending = {
          kind: "select_sea_fog_mode",
          player,
          prompt: `\u6D77\u96FE\uFF1A\u9009\u62E9 1 \u9879\u6548\u679C\uFF08\u8BE5\u89D2\u8272\u767B\u573A\u6240\u9700\u4EA4\u63A5\u6570\u4E3A ${relay}\uFF09`,
          candidates: ["counter", "fog"],
          meta: { value: relay, sourceUid: meta?.sourceUid, sourceName: "\u6D77\u96FE" }
        };
      } else {
        addLog(state, "\u300C\u6D77\u96FE\u300D\uFF1A\u8BE5\u89D2\u8272\u4E0D\u9700\u8981\u4EA4\u63A5\uFF0C\u6CA1\u6709\u53EF\u83B7\u5F97\u7684\u559D\u5F69\u6307\u793A\u7269\u6216\u96FE\u6C14", "system");
      }
      break;
    }
    case "ionize_rest": {
      target.disabledUntilTurn = Math.max(target.disabledUntilTurn, state.turnNumber + 2);
      addLog(
        state,
        `\u300C\u6D0B\u6D41\u7535\u79BB\u300D\uFF1A\u300C${target.name}\u300D\u8FDB\u5165\u4F11\u6B62\u72B6\u6001\uFF08\u76F4\u5230\u4F60\u7684\u4E0B\u56DE\u5408\u5F00\u59CB\uFF09`,
        "effect"
      );
      const resting = unitsOf(state, player).filter((u) => isResting(state, u)).length;
      addLog(
        state,
        `\u300C\u6D0B\u6D41\u7535\u79BB\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A\u4F11\u6B62\u89D2\u8272 ${resting} \u4E2A\uFF0C\u83B7\u5F97 ${resting} \u6B21\u9009\u62E9\u673A\u4F1A`,
        "effect"
      );
      openIonizeChoice(state, player, meta?.sourceUid ?? "", resting);
      break;
    }
    default:
      break;
  }
}
function handleResolvePending(state, action) {
  const pending = state.pending;
  if (!pending) return "\u5F53\u524D\u6CA1\u6709\u9700\u8981\u9009\u62E9\u7684\u6548\u679C";
  if (!pending.candidates.includes(action.uid)) return "\u65E0\u6548\u7684\u9009\u62E9";
  if (pending.kind === "select_deck") {
    const p = state.players[pending.player];
    const idx = p.deck.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return "\u8BE5\u5361\u5DF2\u4E0D\u5728\u5361\u7EC4";
    const card = p.deck[idx];
    const def = CARD_MAP[card.cardId];
    const filterNames = pending.meta?.searchNameIncludes;
    const filterColor = pending.meta?.searchColor;
    const filterType = pending.meta?.searchType;
    if (!def || filterType && def.type !== filterType || filterColor && def.color !== filterColor || filterNames && !filterNames.some((n) => def.name.includes(n)) || pending.meta?.searchSpell && def.type === "character" || pending.meta?.searchInstantSpell && def.type !== "instant" || pending.meta?.searchProgramOrField && def.type !== "program" && def.type !== "field" || pending.meta?.excludeCardId && def.id === pending.meta.excludeCardId || pending.meta?.searchCheerSpell && (def.type === "character" || !(def.text.includes("\u559D\u5F69\u6807\u8BB0") || def.text.includes("\u559D\u5F69\u6307\u793A\u7269")))) {
      return "\u65E0\u6548\u7684\u9009\u62E9";
    }
    const source = pending.meta?.sourceName ?? "\u68C0\u7D22";
    if (pending.meta?.keepInDeck) {
      state.pending = null;
      const copies = pending.meta.copyToHand ?? 0;
      for (let i = 0; i < copies; i += 1) {
        addCardToHand(state, pending.player, {
          uid: `c${state.nextUid++}`,
          cardId: card.cardId,
          owner: pending.player
        });
      }
      addLog(
        state,
        `\u300C${source}\u300D\uFF1A\u4ECE\u5361\u7EC4\u9009\u62E9\u300C${def.name}\u300D\uFF0C\u5C06\u5B83\u7684 ${copies} \u5F20\u590D\u5236\u52A0\u5165\u624B\u724C\uFF08\u539F\u5361\u7559\u5728\u5361\u7EC4\uFF09`,
        "effect"
      );
      return null;
    }
    p.deck.splice(idx, 1);
    state.pending = null;
    if (pending.meta?.toBackstage) {
      p.backstage.push(card);
      addLog(state, `\u300C${source}\u300D\uFF1A\u4ECE\u5361\u7EC4\u5C06\u89D2\u8272\u5361\u300C${def.name}\u300D\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF09\uFF0C\u968F\u540E\u62BD 1 \u5F20\u724C`, "effect");
      if (state.phase !== "ended") drawOne(state, pending.player);
      return null;
    }
    addCardToHand(state, pending.player, card);
    addLog(state, `\u300C${source}\u300D\uFF1A\u4ECE\u5361\u7EC4\u5C06\u300C${def.name}\u300D\u52A0\u5165\u624B\u724C`, "effect");
    const backCopies = pending.meta?.copyShuffledBack ?? 0;
    if (backCopies > 0 && state.phase !== "ended") {
      for (let i = 0; i < backCopies; i += 1) {
        p.deck.push({ uid: `c${state.nextUid++}`, cardId: card.cardId, owner: pending.player });
      }
      shuffle(state, p.deck);
      addLog(state, `\u300C${source}\u300D\uFF1A\u5C06\u300C${def.name}\u300D\u7684 ${backCopies} \u5F20\u590D\u5236\u6D17\u56DE\u5361\u7EC4`, "effect");
    }
    if (pending.meta?.fogIfNameIncludes && def.name.includes(pending.meta.fogIfNameIncludes) && state.phase !== "ended") {
      addFog(state, other(pending.player), pending.meta.fogAmount ?? 0, `\u300C${source}\u300D`);
    }
    if (pending.meta?.echoBuffPerResting !== void 0 && state.phase !== "ended") {
      const resting = countRestingAll(state);
      state.pending = {
        kind: "select_stat_buff",
        player: pending.player,
        prompt: `\u96F7\u9E23\u4F59\u97F5\uFF1A\u4E3A\u300C${def.name}\u300D\u9009\u62E9 1 \u9879\u5F3A\u5316\uFF08\u5F53\u524D\u573A\u4E0A\u4F11\u6B62\u89D2\u8272 ${resting} \u4E2A\uFF09`,
        candidates: ["atk", "def"],
        meta: {
          targetUid: card.uid,
          buffPerResting: pending.meta.echoBuffPerResting,
          sourceName: source
        }
      };
    }
    if (pending.meta?.drawAfter && state.phase !== "ended") {
      addLog(state, `\u300C${source}\u300D\uFF1A\u62BD ${pending.meta.drawAfter} \u5F20\u724C`, "effect");
      drawCards(state, pending.player, pending.meta.drawAfter);
    }
    return null;
  }
  if (pending.kind === "discover") {
    const def = CARD_MAP[action.uid];
    const pool = pending.meta?.discoverPool ?? "blueSpell";
    const poolDefs = pool === "akaneBlueInstant" ? discoverBlueInstantForAkanePool() : pool === "akaneUsedInstant" ? akaneUsedInstantCandidates(state, pending.player).map((id) => CARD_MAP[id]).filter((d) => !!d) : pool === "neutralSpell" ? discoverNeutralSpellPool("neutral_song_request") : discoverBlueSpellPool();
    if (!def || !poolDefs.some((c) => c.id === def.id)) return "\u65E0\u6548\u7684\u9009\u62E9";
    state.pending = null;
    const p = state.players[pending.player];
    const sourceName = pending.meta?.sourceName ?? "\u53D1\u73B0";
    const card = { uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player };
    addCardToHand(state, pending.player, card);
    addLog(state, `\u300C${sourceName}\u300D\uFF1A\u53D1\u73B0\u5E76\u9009\u62E9\u300C${def.name}\u300D\u52A0\u5165\u624B\u724C`, "effect");
    const shuffleCopies = pending.meta?.shuffleCopies ?? 0;
    if (shuffleCopies > 0) {
      for (let i = 0; i < shuffleCopies; i += 1) {
        p.deck.push({ uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player });
      }
      shuffle(state, p.deck);
      addLog(state, `\u300C${sourceName}\u300D\uFF1A\u5C06\u300C${def.name}\u300D\u7684 ${shuffleCopies} \u5F20\u590D\u5236\u6D17\u5165\u724C\u5E93`, "effect");
    }
    if (pending.meta?.spreadCopies) {
      p.deck.push({ uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player });
      shuffle(state, p.deck);
      p.backstage.push({ uid: `c${state.nextUid++}`, cardId: def.id, owner: pending.player });
      addLog(state, `\u300C${sourceName}\u300D\uFF1A\u5C06\u300C${def.name}\u300D\u7684\u590D\u5236\u5206\u522B\u7F6E\u5165\u724C\u5E93\u4E0E\u540E\u53F0`, "effect");
    }
    return null;
  }
  if (pending.kind === "select_hand_discard") {
    const p = state.players[pending.player];
    const idx = p.hand.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return "\u8BE5\u624B\u724C\u5DF2\u4E0D\u5728\u624B\u4E2D";
    state.pending = null;
    const [card] = p.hand.splice(idx, 1);
    p.backstage.push(card);
    addLog(
      state,
      `\u300C${pending.meta?.sourceName ?? "\u6548\u679C"}\u300D\uFF1A\u5F03\u7F6E\u624B\u724C\u300C${CARD_MAP[card.cardId]?.name ?? "\u5361\u724C"}\u300D\u8FDB\u5165\u540E\u53F0`,
      "effect"
    );
    return null;
  }
  if (pending.kind === "select_pay_tier") {
    const p = state.players[pending.player];
    const tier = Number(action.uid);
    if (!Number.isFinite(tier) || tier <= 0) return "\u65E0\u6548\u7684\u9009\u62E9";
    const loc = pending.meta?.sourceUid ? findUnit(state, pending.meta.sourceUid) : null;
    if (!loc) return "\u76EE\u6807\u89D2\u8272\u5DF2\u4E0D\u5728\u573A\u4E0A";
    if (p.aura <= tier) return "\u6C14\u573A\u4E0D\u8DB3\uFF0C\u65E0\u6CD5\u652F\u4ED8\u8BE5\u6863\u4F4D";
    state.pending = null;
    const sourceName = pending.meta?.sourceName ?? "\u5BF9\u5F71\u9080\u6708-\u6708\u57CE\u6FAA";
    loseAura(state, pending.player, tier, `\u300C${sourceName}\u300D`);
    if (isEnded(state)) return null;
    grantUnitStats(state, loc.unit, tier, tier);
    addLog(
      state,
      `\u300C${loc.unit.name}\u300D\uFF1A\u652F\u4ED8 ${tier} \u70B9\u6C14\u573A\uFF0C\u821E\u53F0\u80FD\u529B / \u821E\u53F0\u7ECF\u9A8C +${tier}\uFF08\u5F53\u524D ${atkOf(loc.unit)}/${defOf(loc.unit)}\uFF09`,
      "effect"
    );
    if (isCriticalAura(p.aura, MAX_AURA)) {
      if (!loc.unit.keywords.includes("charm")) {
        loc.unit.keywords.push("charm");
        addLog(
          state,
          `\u300C${loc.unit.name}\u300D\uFF1A\u5782\u5371\u751F\u6548\uFF08\u5DF1\u65B9\u6C14\u573A ${p.aura} \uFF1C ${MAX_AURA / 2}\uFF09\uFF0C\u83B7\u5F97\u300C\u8FF7\u4EBA\u300D`,
          "effect"
        );
      }
    }
    return null;
  }
  if (pending.kind === "select_cook_mode") {
    if (action.uid !== "mark" && action.uid !== "heal") return "\u65E0\u6548\u7684\u9009\u62E9";
    const unitUid = pending.meta?.sourceUid;
    const remaining = pending.meta?.remaining ?? 1;
    if (!unitUid) return "\u65E0\u6548\u7684\u9009\u62E9";
    state.pending = null;
    applyCookChoice(state, pending.player, unitUid, action.uid, remaining - 1);
    return null;
  }
  if (pending.kind === "select_turn_mode") {
    if (action.uid !== "add" && action.uid !== "remove") return "\u65E0\u6548\u7684\u9009\u62E9";
    const friendly = unitsOf(state, pending.player);
    const ids = action.uid === "add" ? friendly.filter((u) => u.marks < maxMarksOf(u.cardId)).map((u) => u.uid) : friendly.filter((u) => u.marks >= 1).map((u) => u.uid);
    if (ids.length === 0) return "\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u76EE\u6807\u89D2\u8272";
    state.pending = {
      kind: "select_target",
      player: pending.player,
      prompt: action.uid === "add" ? "\u56DE\u8F6C\u5149\u6D41\uFF1A\u9009\u62E9\u8981\u6DFB\u52A0 1 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272" : "\u56DE\u8F6C\u5149\u6D41\uFF1A\u9009\u62E9\u8981\u6458\u9664 1 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u53CB\u65B9\u89D2\u8272",
      candidates: ids,
      meta: {
        op: action.uid === "add" ? "turn_add_mark" : "turn_remove_mark",
        sourceUid: pending.meta?.sourceUid,
        sourceName: "\u56DE\u8F6C\u5149\u6D41"
      }
    };
    return null;
  }
  if (pending.kind === "select_nagisa_mode") {
    if (action.uid !== "heal" && action.uid !== "draw") return "\u65E0\u6548\u7684\u9009\u62E9";
    state.pending = null;
    if (action.uid === "heal") {
      healHero(state, pending.player, 500, "\u300C\u62A5\u6069\u7684\u56DE\u793C\u300D");
    } else {
      addLog(state, "\u300C\u62A5\u6069\u7684\u56DE\u793C\u300D\uFF1A\u62BD 1 \u5F20\u724C", "effect");
      drawOne(state, pending.player);
    }
    return null;
  }
  if (pending.kind === "select_program") {
    let loc = null;
    for (const pi of [0, 1]) {
      const pl = state.players[pi];
      const idx = pl.programs.findIndex((c) => c !== null && c.uid === action.uid);
      if (idx >= 0) {
        loc = { owner: pi, zone: "program", idx, card: pl.programs[idx] };
        break;
      }
      if (pl.field && pl.field.uid === action.uid) {
        loc = { owner: pi, zone: "field", card: pl.field };
        break;
      }
    }
    if (!loc) return "\u76EE\u6807\u6CD5\u672F\u5361\u5DF2\u4E0D\u5728\u573A\u4E0A";
    state.pending = null;
    const sourceName = pending.meta?.sourceName ?? "\u6548\u679C";
    if (pending.meta?.programOp === "destroy_spell") {
      const ownerP = state.players[loc.owner];
      if (loc.zone === "program") ownerP.programs[loc.idx] = null;
      else ownerP.field = null;
      ownerP.backstage.push(loc.card);
      const zoneLabel = loc.zone === "program" ? "\u8282\u76EE" : "\u573A\u5730";
      addLog(
        state,
        `\u300C${sourceName}\u300D\uFF1A\u7834\u574F${zoneLabel}\u300C${CARD_MAP[loc.card.cardId]?.name ?? "\u6CD5\u672F\u5361"}\u300D\u5E76\u9001\u5165\u6301\u6709\u8005\u540E\u53F0`,
        "effect"
      );
      return null;
    }
    if (loc.zone !== "program" || loc.owner !== pending.player) return "\u65E0\u6548\u7684\u9009\u62E9";
    const n = pending.meta?.value ?? 1;
    loc.card.cheerCounters = (loc.card.cheerCounters ?? 0) + n;
    addLog(
      state,
      `\u300C${sourceName}\u300D\uFF1A\u4E3A\u8282\u76EE\u300C${CARD_MAP[loc.card.cardId]?.name ?? "\u8282\u76EE"}\u300D\u653E\u7F6E ${n} \u679A\u559D\u5F69\u6307\u793A\u7269\uFF08\u5F53\u524D ${loc.card.cheerCounters} \u679A\uFF09`,
      "effect"
    );
    if (pending.meta?.programOp === "maestro_counter" && !isEnded(state)) {
      const totalCounters = cheerCountersOf(state, pending.player);
      if (totalCounters >= 4) {
        addLog(state, `\u300C\u6307\u6325\u5BB6\xB7\u68A8\u7EEA\u300D\uFF1A\u559D\u5F69\u6307\u793A\u7269\u5408\u8BA1\u5DF2\u8FBE ${totalCounters} \u4E2A\uFF08\u22654\uFF09\uFF0C\u989D\u5916\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, pending.player);
      }
    }
    return null;
  }
  if (pending.kind === "select_bird_fish_mode") {
    if (action.uid !== "reduce" && action.uid !== "gain") return "\u65E0\u6548\u7684\u9009\u62E9";
    const remaining = pending.meta?.remaining ?? 1;
    state.pending = null;
    applyBirdFishChoice(state, pending.player, action.uid, remaining - 1);
    return null;
  }
  if (pending.kind === "select_shopping_mode") {
    if (!pending.candidates.includes(action.uid)) return "\u65E0\u6548\u7684\u9009\u62E9";
    const remaining = pending.meta?.remaining ?? 1;
    state.pending = null;
    resolveShoppingChoice(state, pending.player, action.uid, pending.candidates, remaining - 1);
    return null;
  }
  if (pending.kind === "select_zone_card") {
    const p = state.players[pending.player];
    const stage = pending.meta?.zoneStage ?? "character";
    const sourceName = pending.meta?.sourceName ?? "\u5408\u5BBF\u65E5\u7684\u65E9\u9910";
    const dIdx = p.deck.findIndex((c) => c.uid === action.uid);
    const bIdx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (dIdx < 0 && bIdx < 0) return "\u8BE5\u5361\u5DF2\u4E0D\u5728\u5361\u7EC4\u6216\u540E\u53F0";
    const card = dIdx >= 0 ? p.deck[dIdx] : p.backstage[bIdx];
    const def = CARD_MAP[card.cardId];
    const ok2 = !!def && (stage === "character" ? def.type === "character" : def.type !== "character");
    if (!ok2) return "\u65E0\u6548\u7684\u9009\u62E9";
    if (dIdx >= 0) p.deck.splice(dIdx, 1);
    else p.backstage.splice(bIdx, 1);
    addCardToHand(state, pending.player, card);
    addLog(
      state,
      `\u300C${sourceName}\u300D\uFF1A\u4ECE${dIdx >= 0 ? "\u5361\u7EC4" : "\u540E\u53F0"}\u5C06${stage === "character" ? "\u89D2\u8272\u5361" : "\u6CD5\u672F\u5361"}\u300C${def.name}\u300D\u52A0\u5165\u624B\u724C`,
      "effect"
    );
    if (stage === "character") {
      const spellIds = [...p.deck, ...p.backstage].filter((c) => {
        if (c.uid === pending.meta?.sourceUid) return false;
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== "character";
      }).map((c) => c.uid);
      if (spellIds.length > 0) {
        state.pending = {
          kind: "select_zone_card",
          player: pending.player,
          prompt: "\u5408\u5BBF\u65E5\u7684\u65E9\u9910\uFF1A\u4ECE\u5361\u7EC4\u6216\u540E\u53F0\u9009\u62E9 1 \u5F20\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C",
          candidates: spellIds,
          meta: { zoneStage: "spell", sourceName }
        };
      } else {
        state.pending = null;
      }
    } else {
      state.pending = null;
    }
    return null;
  }
  if (pending.kind === "select_sea_fog_mode") {
    if (action.uid !== "counter" && action.uid !== "fog") return "\u65E0\u6548\u7684\u9009\u62E9";
    const n = pending.meta?.value ?? 0;
    state.pending = null;
    if (action.uid === "counter") {
      const p = state.players[pending.player];
      const prog = p.programs.find((c) => c && c.uid === pending.meta?.sourceUid);
      if (prog) {
        prog.cheerCounters = (prog.cheerCounters ?? 0) + n;
        addLog(
          state,
          `\u300C\u6D77\u96FE\u300D\uFF1A\u4E3A\u81EA\u8EAB\u6DFB\u52A0 ${n} \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF08\u5F53\u524D ${prog.cheerCounters} \u4E2A\uFF09`,
          "effect"
        );
      }
    } else {
      addFog(state, other(pending.player), n, "\u300C\u6D77\u96FE\u300D");
    }
    return null;
  }
  if (pending.kind === "select_ionize_mode") {
    if (!pending.candidates.includes(action.uid)) return "\u65E0\u6548\u7684\u9009\u62E9";
    const p = state.players[pending.player];
    const remaining = pending.meta?.remaining ?? 1;
    const sourceUid = pending.meta?.sourceUid ?? "";
    const sourceName = pending.meta?.sourceName ?? "\u6D0B\u6D41\u7535\u79BB";
    if (action.uid === "char") {
      const cands = ionizeBackstageCandidates(state, pending.player);
      if (cands.length === 0) return "\u540E\u53F0\u6CA1\u6709\u7B26\u5408\u6761\u4EF6\u7684\u89D2\u8272\u5361";
      state.pending = {
        kind: "select_ionize_char",
        player: pending.player,
        prompt: "\u6D0B\u6D41\u7535\u79BB\uFF1A\u9009\u62E9 1 \u5F20\u540E\u53F0\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C",
        candidates: cands,
        meta: { remaining: remaining - 1, sourceUid, sourceName }
      };
      return null;
    }
    state.pending = null;
    if (action.uid === "draw") {
      addLog(state, `\u300C${sourceName}\u300D\uFF1A\u62BD 1 \u5F20\u724C`, "effect");
      drawOne(state, pending.player);
    } else if (action.uid === "counter") {
      const prog = p.programs.find((c) => c && c.uid === sourceUid);
      if (prog) {
        prog.cheerCounters = (prog.cheerCounters ?? 0) + 1;
        addLog(
          state,
          `\u300C${sourceName}\u300D\uFF1A\u4E3A\u81EA\u8EAB\u6DFB\u52A0 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF08\u5F53\u524D ${prog.cheerCounters} \u4E2A\uFF09`,
          "effect"
        );
      }
    } else if (action.uid === "reduce") {
      loseAura(state, other(pending.player), 400, `\u300C${sourceName}\u300D`);
    }
    if (!isEnded(state) && remaining - 1 > 0) {
      openIonizeChoice(state, pending.player, sourceUid, remaining - 1);
    }
    return null;
  }
  if (pending.kind === "select_ionize_char") {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return "\u8BE5\u5361\u5DF2\u4E0D\u5728\u540E\u53F0";
    const card = p.backstage[idx];
    const def = CARD_MAP[card.cardId];
    if (!def || def.type !== "character" || !UNSETTLED_WEATHER_MEMBERS.some((n) => def.name.replace(/\s+/g, "").includes(n))) {
      return "\u65E0\u6548\u7684\u9009\u62E9";
    }
    p.backstage.splice(idx, 1);
    addCardToHand(state, pending.player, card);
    addLog(
      state,
      `\u300C${pending.meta?.sourceName ?? "\u6D0B\u6D41\u7535\u79BB"}\u300D\uFF1A\u4ECE\u540E\u53F0\u5C06\u300C${def.name}\u300D\u52A0\u5165\u624B\u724C`,
      "effect"
    );
    const remaining = pending.meta?.remaining ?? 0;
    state.pending = null;
    if (remaining > 0 && !isEnded(state)) {
      openIonizeChoice(state, pending.player, pending.meta?.sourceUid ?? "", remaining);
    }
    return null;
  }
  if (pending.kind === "select_study_mode") {
    if (action.uid !== "atk" && action.uid !== "draw") return "\u65E0\u6548\u7684\u9009\u62E9";
    if (action.uid === "atk") {
      const ids = unitsOf(state, pending.player).map((u) => u.uid);
      if (ids.length === 0) return "\u6CA1\u6709\u53CB\u65B9\u89D2\u8272";
      state.pending = {
        kind: "select_target",
        player: pending.player,
        prompt: "\u5B66\u8BC6\u4FEE\u884C\uFF1A\u9009\u62E9\u76F4\u5230\u56DE\u5408\u7ED3\u675F\u821E\u53F0\u80FD\u529B +1000 \u7684\u53CB\u65B9\u89D2\u8272",
        candidates: ids,
        meta: { op: "temp_atk", value: 1e3, sourceName: "\u5B66\u8BC6\u4FEE\u884C" }
      };
      return null;
    }
    state.pending = null;
    const p = state.players[pending.player];
    const charCandidates = p.deck.filter((c) => CARD_MAP[c.cardId]?.type === "character");
    if (charCandidates.length > 0) {
      const drawn = charCandidates[Math.floor(rand(state) * charCandidates.length)];
      const di = p.deck.findIndex((c) => c.uid === drawn.uid);
      if (di >= 0) p.deck.splice(di, 1);
      drawn.bonusAtk = (drawn.bonusAtk ?? 0) + 400;
      drawn.bonusDef = (drawn.bonusDef ?? 0) + 200;
      addCardToHand(state, pending.player, drawn);
      addLog(
        state,
        `\u300C\u5B66\u8BC6\u4FEE\u884C\u300D\uFF1A\u4ECE\u5361\u7EC4\u968F\u673A\u5C06\u89D2\u8272\u5361\u300C${CARD_MAP[drawn.cardId]?.name ?? "\u89D2\u8272\u5361"}\u300D\u52A0\u5165\u624B\u724C\uFF0C\u5E76\u4F7F\u5176\u83B7\u5F97 +400/+200`,
        "effect"
      );
    } else {
      addLog(state, `\u300C\u5B66\u8BC6\u4FEE\u884C\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u89D2\u8272\u5361`, "system");
    }
    return null;
  }
  if (pending.kind === "select_arc_mode") {
    if (action.uid !== "token" && action.uid !== "spell") return "\u65E0\u6548\u7684\u9009\u62E9";
    const p = state.players[pending.player];
    state.pending = null;
    if (action.uid === "token") {
      const atk = pending.meta?.tokenAtk ?? 0;
      const def = pending.meta?.tokenDef ?? 0;
      const tokenUnit = summonToken(state, pending.player, "token_sub", {
        atk,
        def,
        name: "\u66FF\u8865",
        keywords: ["flash", "spotlight"],
        text: `\u300C\u96FE\u95F4\u7535\u5F27\u300D\u521B\u5EFA\u7684\u66FF\u8865\uFF1A\u805A\u5149\u3001\u5FEB\u95EA\uFF1B\u821E\u53F0\u80FD\u529B ${atk} / \u821E\u53F0\u7ECF\u9A8C ${def}\u3002`
      });
      if (tokenUnit) addLog(state, `\u300C\u96FE\u95F4\u7535\u5F27\u300D\uFF1A\u521B\u5EFA\u62E5\u6709\u5FEB\u95EA\u548C\u805A\u5149\u7684\u66FF\u8865\uFF08${atk}/${def}\uFF09`, "effect");
      const chars = p.deck.filter((c) => CARD_MAP[c.cardId]?.type === "character");
      if (chars.length > 0) {
        const chosen = chars[Math.floor(rand(state) * chars.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        addCardToHand(state, pending.player, chosen);
        addLog(
          state,
          `\u300C\u96FE\u95F4\u7535\u5F27\u300D\uFF1A\u4ECE\u5361\u7EC4\u968F\u673A\u5C06\u89D2\u8272\u5361\u300C${CARD_MAP[chosen.cardId]?.name ?? "\u89D2\u8272\u5361"}\u300D\u52A0\u5165\u624B\u724C`,
          "effect"
        );
      } else {
        addLog(state, `\u300C\u96FE\u95F4\u7535\u5F27\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u89D2\u8272\u5361`, "system");
      }
    } else {
      const spells = p.deck.filter((c) => {
        const d = CARD_MAP[c.cardId];
        return !!d && d.type !== "character";
      });
      if (spells.length > 0) {
        const chosen = spells[Math.floor(rand(state) * spells.length)];
        const di = p.deck.findIndex((c) => c.uid === chosen.uid);
        if (di >= 0) p.deck.splice(di, 1);
        addCardToHand(state, pending.player, chosen);
        addLog(
          state,
          `\u300C\u96FE\u95F4\u7535\u5F27\u300D\uFF1A\u4ECE\u5361\u7EC4\u968F\u673A\u5C06\u6CD5\u672F\u5361\u300C${CARD_MAP[chosen.cardId]?.name ?? "\u6CD5\u672F\u5361"}\u300D\u52A0\u5165\u624B\u724C`,
          "effect"
        );
      } else {
        addLog(state, `\u300C\u96FE\u95F4\u7535\u5F27\u300D\uFF1A\u5361\u7EC4\u4E2D\u6CA1\u6709\u6CD5\u672F\u5361`, "system");
      }
      addFog(state, other(pending.player), 1, "\u300C\u96FE\u95F4\u7535\u5F27\u300D");
    }
    return null;
  }
  if (pending.kind === "select_stat_buff") {
    if (action.uid !== "atk" && action.uid !== "def") return "\u65E0\u6548\u7684\u9009\u62E9";
    const p = state.players[pending.player];
    const card = [...p.hand, ...p.backstage].find((c) => c.uid === pending.meta?.targetUid);
    if (!card) return "\u76EE\u6807\u5361\u724C\u5DF2\u4E0D\u5728\u624B\u724C\u6216\u540E\u53F0";
    const per = pending.meta?.buffPerResting ?? 200;
    const resting = countRestingAll(state);
    const bonus = resting * per;
    const cardDef = CARD_MAP[card.cardId];
    const cardNm = cardDef?.name ?? "\u5361\u724C";
    if (action.uid === "atk") card.bonusAtk = (card.bonusAtk ?? 0) + bonus;
    else card.bonusDef = (card.bonusDef ?? 0) + bonus;
    state.pending = null;
    addLog(
      state,
      `\u300C${pending.meta?.sourceName ?? "\u96F7\u9E23\u4F59\u97F5"}\u300D\uFF1A\u4F7F\u300C${cardNm}\u300D\u6C38\u4E45\u83B7\u5F97\u821E\u53F0${action.uid === "atk" ? "\u80FD\u529B" : "\u7ECF\u9A8C"} +${bonus}\uFF08\u573A\u4E0A\u4F11\u6B62\u89D2\u8272 ${resting} \u4E2A \xD7 ${per}\uFF09`,
      "effect"
    );
    return null;
  }
  if (pending.kind === "select_fog_card") {
    const p = state.players[pending.player];
    let zone = null;
    let card;
    const deckIdx = p.deck.findIndex((c) => c.uid === action.uid);
    if (deckIdx >= 0) {
      const d = CARD_MAP[p.deck[deckIdx].cardId];
      if (d && d.text.includes("\u96FE\u6C14\u6307\u793A\u7269") && d.text !== void 0) {
        card = p.deck[deckIdx];
        p.deck.splice(deckIdx, 1);
        zone = "deck";
      }
    }
    if (!zone) {
      const bsIdx = p.backstage.findIndex((c) => c.uid === action.uid);
      if (bsIdx >= 0) {
        const d = CARD_MAP[p.backstage[bsIdx].cardId];
        if (d && d.text.includes("\u96FE\u6C14\u6307\u793A\u7269")) {
          card = p.backstage[bsIdx];
          p.backstage.splice(bsIdx, 1);
          zone = "backstage";
        }
      }
    }
    if (!card || !zone) return "\u65E0\u6548\u7684\u9009\u62E9";
    state.pending = null;
    addCardToHand(state, pending.player, card);
    addLog(
      state,
      `\u300C\u96FE\u6708-\u795E\u5BAB\u5BFA\u5176\u65B9\u300D\uFF1A\u4ECE${zone === "deck" ? "\u5361\u7EC4" : "\u540E\u53F0"}\u5C06\u300C${CARD_MAP[card.cardId]?.name ?? "\u5361\u724C"}\u300D\u52A0\u5165\u624B\u724C`,
      "effect"
    );
    return null;
  }
  if (pending.kind === "select_target") {
    const loc = findUnit(state, action.uid);
    if (!loc) return "\u76EE\u6807\u89D2\u8272\u5DF2\u4E0D\u5728\u573A\u4E0A";
    state.pending = null;
    const op = pending.meta?.op;
    if (!op) return null;
    applyPendingOp(state, pending.player, loc.unit, op, pending.meta);
    const drawAfter = pending.meta?.drawAfter ?? 0;
    if (drawAfter > 0 && state.phase !== "ended") {
      drawCards(state, pending.player, drawAfter);
    }
    return null;
  }
  if (pending.kind === "pick_top2") {
    const top = pending.meta?.topCards ?? [];
    const chosen = top.find((c) => c.uid === action.uid);
    const otherCard = top.find((c) => c.uid !== action.uid);
    if (!chosen || !otherCard) return "\u65E0\u6548\u7684\u9009\u62E9";
    state.pending = null;
    addCardToHand(state, pending.player, chosen);
    state.players[pending.player].deck.push(otherCard);
    addLog(state, `\u300C${pending.meta?.sourceName ?? "\u8C03\u5F8B"}\u300D\uFF1A\u9009\u62E9 1 \u5F20\u52A0\u5165\u624B\u724C\uFF0C\u53E6 1 \u5F20\u7F6E\u4E8E\u724C\u5E93\u5E95`, "effect");
    return null;
  }
  if (pending.kind === "select_backstage_character" && pending.meta?.specialSummon) {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return "\u8BE5\u5361\u5DF2\u4E0D\u5728\u540E\u53F0";
    if (!pending.candidates.includes(action.uid)) return "\u65E0\u6548\u7684\u9009\u62E9";
    const card = p.backstage[idx];
    const def = CARD_MAP[card.cardId];
    if (!def || def.type !== "character" || def.key) return "\u8BE5\u89D2\u8272\u4E0D\u80FD\u901A\u8FC7\u8FD4\u573A\u5B89\u53EF\u7279\u6B8A\u767B\u573A";
    const slot = findEmptySlot(p);
    if (slot < 0) return "\u573A\u4E0A\u6CA1\u6709\u7A7A\u7684\u89D2\u8272\u4F4D";
    p.backstage.splice(idx, 1);
    state.pending = null;
    const unit = makeUnitFromDef(def.id, pending.player, card.uid, {
      enteredTurn: state.turnNumber,
      position: "defense",
      baseAtk: (def.atk ?? 0) + (card.bonusAtk ?? 0),
      baseDef: (def.def ?? 0) + (card.bonusDef ?? 0),
      keywords: Array.from(/* @__PURE__ */ new Set([...def.keywords ?? [], ...card.grantKeywords ?? []]))
    });
    p.units[slot] = unit;
    refreshFogStats(state);
    addLog(state, `\u300C\u8FD4\u573A\u5B89\u53EF\u300D\uFF1A\u540E\u53F0\u89D2\u8272\u300C${unit.name}\u300D\u4EE5\u5B88\u5907\u8868\u793A\u7279\u6B8A\u767B\u573A\uFF08\u4E0D\u5360\u5E38\u89C4\u767B\u573A\u6B21\u6570\uFF09`, "effect");
    triggerFieldOnDefenseEnter(state, pending.player);
    if (!isEnded(state)) triggerOnPlay(state, unit);
    return null;
  }
  if (pending.kind === "select_backstage_spell" && pending.meta?.banishThenDraw) {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return "\u8BE5\u5361\u5DF2\u4E0D\u5728\u540E\u53F0";
    if (!pending.candidates.includes(action.uid)) return "\u65E0\u6548\u7684\u9009\u62E9";
    const [card] = p.backstage.splice(idx, 1);
    state.pending = null;
    p.banished.push(card);
    const nm = CARD_MAP[card.cardId]?.name ?? "\u5361\u724C";
    addLog(state, `\u300C\u5E55\u540E\u732E\u796D\u300D\uFF1A\u540E\u53F0\u7684\u300C${nm}\u300D\u4ECE\u6E38\u620F\u4E2D\u9664\u5916`, "effect");
    if (!isEnded(state)) drawOne(state, pending.player);
    if (!isEnded(state)) healHero(state, pending.player, 500, "\u300C\u5E55\u540E\u732E\u796D\u300D");
    return null;
  }
  if (pending.kind === "select_backstage_character") {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex((c) => c.uid === action.uid);
    if (idx < 0) return "\u8BE5\u5361\u5DF2\u4E0D\u5728\u540E\u53F0";
    const [card] = p.backstage.splice(idx, 1);
    state.pending = null;
    addCardToHand(state, pending.player, card);
    addLog(state, `\u300C\u5B89\u53EF\u66F2\u300D\uFF1A\u4ECE\u540E\u53F0\u5C06 1 \u5F20\u89D2\u8272\u5361\u52A0\u5165\u624B\u724C`, "effect");
    return null;
  }
  if (pending.kind === "select_backstage_spell") {
    const p = state.players[pending.player];
    const idx = p.backstage.findIndex(
      (c) => c.uid === action.uid && CARD_MAP[c.cardId]?.type !== "character"
    );
    if (idx < 0) return "\u8BE5\u6CD5\u672F\u5361\u5DF2\u4E0D\u5728\u540E\u53F0";
    const [card] = p.backstage.splice(idx, 1);
    state.pending = null;
    addCardToHand(state, pending.player, card);
    addLog(state, `\u300C\u591C\xB7\u79D8\u5BC6\u5267\u672C\u300D\uFF1A\u4ECE\u540E\u53F0\u5C06 1 \u5F20\u6CD5\u672F\u5361\u52A0\u5165\u624B\u724C`, "effect");
    return null;
  }
  if (pending.kind === "select_akane_skill") {
    if (action.uid !== "atk" && action.uid !== "def") return "\u65E0\u6548\u7684\u9009\u62E9";
    state.pending = null;
    const own = unitsOf(state, pending.player);
    for (const u of own) {
      if (action.uid === "atk") grantUnitStats(state, u, 200, 0);
      else grantUnitStats(state, u, 0, 200);
    }
    addLog(
      state,
      `\u82F1\u96C4\u6280\u80FD\u300C\u6289\u62E9\u300D\uFF1A\u5DF1\u65B9\u573A\u4E0A ${own.length} \u4E2A\u89D2\u8272\u83B7\u5F97 ${action.uid === "atk" ? "+200 \u821E\u53F0\u80FD\u529B" : "+200 \u821E\u53F0\u7ECF\u9A8C"}`,
      "effect"
    );
    return null;
  }
  if (pending.kind === "select_option") {
    if (pending.meta?.optionGroup !== "night_store") return "\u65E0\u6548\u7684\u9009\u9879";
    if (action.uid !== "heal" && action.uid !== "loot") return "\u65E0\u6548\u7684\u9009\u62E9";
    const player = pending.player;
    const p = state.players[player];
    state.pending = null;
    if (action.uid === "heal") {
      healHero(state, player, 1e3, "\u300C\u6DF1\u591C\u4FBF\u5229\u5E97\u300D");
      return null;
    }
    addLog(state, "\u300C\u6DF1\u591C\u4FBF\u5229\u5E97\u300D\uFF1A\u62BD 2 \u5F20\u724C", "effect");
    drawCards(state, player, 2);
    if (isEnded(state)) return null;
    if (p.hand.length === 0) {
      addLog(state, "\u300C\u6DF1\u591C\u4FBF\u5229\u5E97\u300D\uFF1A\u624B\u724C\u4E3A\u7A7A\uFF0C\u8DF3\u8FC7\u5F03\u724C", "system");
      return null;
    }
    state.pending = {
      kind: "select_hand_discard",
      player,
      prompt: "\u6DF1\u591C\u4FBF\u5229\u5E97\uFF1A\u9009\u62E9 1 \u5F20\u624B\u724C\u5F03\u7F6E\u8FDB\u5165\u540E\u53F0",
      candidates: p.hand.map((c) => c.uid),
      meta: { sourceName: "\u6DF1\u591C\u4FBF\u5229\u5E97" }
    };
    return null;
  }
  return null;
}
function triggerEndTurn(state, player) {
  if (state.phase === "ended") return;
  const p = state.players[player];
  const friendly = unitsOf(state, player);
  const defenseCount = friendly.filter((u) => u.position === "defense").length;
  for (const unit of friendly) {
    if (isEnded(state)) return;
    if (unit.cardId === "red_cheer_leader") {
      if (friendly.some((u) => u.marks >= 2)) {
        healHero(state, player, 500, `\u300C\u5E94\u63F4\u56E2\u957F\xB7\u674F\u300D\u7684\u56DE\u5408\u7ED3\u675F\u6548\u679C`);
      }
    } else if (unit.cardId === "yoru_backstage_fingers") {
      if (p.backstage.length >= 3) {
        healHero(state, player, 500, `\u300C\u591C\xB7\u5E55\u540E\u4E4B\u624B\u300D\u7684\u56DE\u5408\u7ED3\u675F\u6548\u679C`);
      }
    }
  }
  for (const program of p.programs) {
    if (!program) continue;
    if (isEnded(state)) return;
    if (program.cardId === "neutral_dawn_fog_moon_rain") {
      if (program.dormantUntilTurn !== void 0 && state.turnNumber < program.dormantUntilTurn) {
        addLog(state, `\u8282\u76EE\u300C\u5929\u660E\u96FE\u6708\u96E8\u300D\uFF1A\u4F11\u7720\u4E2D\uFF0C\u56DE\u5408\u7ED3\u675F\u65F6\u62BD 1 \u5F20\u724C`, "effect");
        drawOne(state, player);
        if (isEnded(state)) return;
      }
      if (program.dormantChargeTurn === state.turnNumber) {
        const used = p.extraSummonsUsed ?? 0;
        if (used > 0) {
          program.dormantUntilTurn = state.turnNumber + used * 2 + 2;
          addLog(
            state,
            `\u8282\u76EE\u300C\u5929\u660E\u96FE\u6708\u96E8\u300D\uFF1A\u672C\u56DE\u5408\u989D\u5916\u767B\u573A ${used} \u6B21\uFF0C\u83B7\u5F97 ${used} \u4E2A\u4F11\u7720\u56DE\u5408`,
            "effect"
          );
        } else {
          addLog(state, `\u8282\u76EE\u300C\u5929\u660E\u96FE\u6708\u96E8\u300D\uFF1A\u672C\u56DE\u5408\u672A\u8FDB\u884C\u989D\u5916\u767B\u573A\uFF0C\u4E0D\u83B7\u5F97\u4F11\u7720\u56DE\u5408`, "effect");
        }
      }
    }
    switch (program.cardId) {
      case "blue_tuning_room":
        if (defenseCount >= 2) healHero(state, player, 500, `\u8282\u76EE\u300C\u8C03\u97F3\u5BA4\u300D`);
        break;
      case "mio_etude":
        if (defenseCount >= 3) healHero(state, player, 1e3, `\u8282\u76EE\u300C\u6FAA\xB7\u7EC3\u4E60\u66F2\u300D`);
        break;
      case "blue_cool_style":
        if (defenseCount >= 2) {
          addLog(state, `\u8282\u76EE\u300C\u82CD\u4E4B\u7F8E\u5B66\u300D\uFF1A\u63A7\u5236 2 \u4E2A\u4EE5\u4E0A\u5B88\u5907\u8868\u793A\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
          drawOne(state, player);
        }
        break;
      case "white_star_maker":
        if (friendly.length >= 3) healHero(state, player, 500, `\u8282\u76EE\u300C\u9020\u661F\u8BA1\u5212\u300D`);
        break;
      case "red_ribbon_stage":
        if (friendly.some((u) => u.marks >= 2)) {
          program.cheerCounters = (program.cheerCounters ?? 0) + 1;
          addLog(state, `\u8282\u76EE\u300C\u5F69\u5E26\u821E\u53F0\u300D\uFF1A\u6709\u5E26 2 \u679A\u559D\u5F69\u6807\u8BB0\u7684\u89D2\u8272\uFF0C\u62BD 1 \u5F20\u724C\u5E76\u4E3A\u8FD9\u5F20\u5361\u653E\u7F6E 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF08\u5F53\u524D ${program.cheerCounters} \u4E2A\uFF09`, "effect");
          drawOne(state, player);
        }
        break;
      case "yellow_afterglow":
        if (friendly.some((u) => u.attacksUsed > 0)) {
          addLog(state, `\u8282\u76EE\u300C\u4F59\u97F5\u821E\u53F0\u300D\uFF1A\u672C\u56DE\u5408\u6709\u89D2\u8272\u653B\u51FB\u8FC7\uFF0C\u62BD 1 \u5F20\u724C`, "effect");
          drawOne(state, player);
        }
        break;
      case "neutral_tide_rhythm":
        healHero(state, player, 200, "\u8282\u76EE\u300C\u661F\u6F6E\u8282\u62CD\u300D");
        break;
      default:
        break;
    }
  }
  if (!isEnded(state) && p.field?.cardId === "white_gala_stage" && p.normalSummonUsed) {
    healHero(state, player, 500, `\u573A\u5730\u300C\u5E86\u5178\u821E\u53F0\u300D`);
  }
  for (let i = 0; i < p.programs.length; i += 1) {
    if (isEnded(state)) break;
    const prog = p.programs[i];
    if (!prog || prog.cardId !== "red_counter_stage") continue;
    if (friendly.some((u) => u.marks > 0)) {
      prog.cheerCounters = (prog.cheerCounters ?? 0) + 1;
      addLog(state, `\u8282\u76EE\u300C\u805A\u5149\u6307\u6325\u53F0\u300D\uFF1A\u573A\u4E0A\u6709\u5E26\u6807\u8BB0\u89D2\u8272\uFF0C\u653E\u7F6E 1 \u4E2A\u559D\u5F69\u6307\u793A\u7269\uFF08\u5F53\u524D ${prog.cheerCounters} \u4E2A\uFF09`, "effect");
    }
  }
  for (let i = 0; i < p.programs.length; i += 1) {
    if (isEnded(state)) break;
    const prog = p.programs[i];
    if (!prog || prog.cardId !== "blue_resonance_studio") continue;
    const used = p.spellsCastThisTurn ?? 0;
    if (used >= 2) {
      addLog(state, `\u8282\u76EE\u300C\u5171\u9E23\u8C03\u5F8B\u5BA4\u300D\uFF1A\u672C\u56DE\u5408\u5DF2\u4F7F\u7528 ${used} \u5F20\u5373\u5174\u6CD5\u672F\uFF0C\u4EA7\u751F\u5171\u9E23\u6548\u679C\u4F24\u5BB3`, "effect");
      loseAura(state, other(player), 400, "\u8282\u76EE\u300C\u5171\u9E23\u8C03\u5F8B\u5BA4\u300D\u7684\u6548\u679C\u4F24\u5BB3");
      if (!isEnded(state)) drawOne(state, player);
    }
  }
  for (const fieldOwner of [0, 1]) {
    if (isEnded(state)) break;
    const fid = state.players[fieldOwner].field?.cardId;
    if (!fid) continue;
    if (fid === "neutral_rooftop_practice") {
      if (unitsOf(state, player).some((u) => u.positionChanged)) {
        addLog(state, "\u573A\u5730\u300C\u5929\u53F0\u7EC3\u4E60\u573A\u300D\uFF1A\u5F53\u524D\u56DE\u5408\u73A9\u5BB6\u672C\u56DE\u5408\u5207\u6362\u8FC7\u8868\u793A\u5F62\u5F0F\uFF0C\u62BD 1 \u5F20\u724C", "effect");
        drawOne(state, player);
      }
    } else if (fid === "neutral_old_port_depot") {
      for (const pi of [0, 1]) {
        if (isEnded(state)) break;
        const theirUnits = unitsOf(state, pi);
        if (theirUnits.length > 0 && theirUnits.every((u) => u.position === "defense")) {
          healHero(state, pi, 300, "\u573A\u5730\u300C\u65E7\u6E2F\u4ED3\u5E93\u5267\u573A\u300D");
        }
      }
    } else if (fid === "neutral_tv_tower") {
      const attackers = unitsOf(state, player).filter((u) => u.position === "attack");
      if (attackers.length > 0) {
        for (const u of attackers) grantUnitStats(state, u, 200, 0);
        addLog(
          state,
          `\u573A\u5730\u300C\u661F\u89C1\u7535\u89C6\u5854\u300D\uFF1A\u8F6C\u64AD\u4FE1\u53F7\u589E\u5E45\uFF0C${attackers.map((u) => `\u300C${u.name}\u300D`).join("\u3001")} \u821E\u53F0\u80FD\u529B +200`,
          "effect"
        );
      }
    } else if (fid === "neutral_star_grand_theater") {
      addAuraUncapped(state, 0, 500, "\u573A\u5730\u300C\u661F\u89C1\u5927\u5267\u573A\u300D");
      addAuraUncapped(state, 1, 500, "\u573A\u5730\u300C\u661F\u89C1\u5927\u5267\u573A\u300D");
      if (!isEnded(state) && unitsOf(state, player).length >= 3) {
        addLog(state, "\u573A\u5730\u300C\u661F\u89C1\u5927\u5267\u573A\u300D\uFF1A\u5F53\u524D\u56DE\u5408\u73A9\u5BB6\u573A\u4E0A\u89D2\u8272\u4E0D\u5C11\u4E8E 3 \u4E2A\uFF0C\u989D\u5916\u62BD 1 \u5F20\u724C", "effect");
        drawOne(state, player);
      }
    }
  }
  for (const fieldOwner of [0, 1]) {
    if (isEnded(state)) break;
    if (state.players[fieldOwner].field?.cardId !== "neutral_dessert_time") continue;
    addAuraUncapped(state, 0, 300, "\u573A\u5730\u300C\u751C\u70B9\u65F6\u5149\u300D");
    addAuraUncapped(state, 1, 300, "\u573A\u5730\u300C\u751C\u70B9\u65F6\u5149\u300D");
  }
  for (const fieldOwner of [0, 1]) {
    if (isEnded(state)) break;
    if (state.players[fieldOwner].field?.cardId !== "rinne_dream_stage") continue;
    const restingUnits = unitsOf(state, player).filter((u) => isResting(state, u));
    for (const u of restingUnits) {
      grantUnitStats(state, u, 200, 200);
    }
    addLog(
      state,
      restingUnits.length > 0 ? `\u573A\u5730\u300C\u68A6\u4E2D\u821E\u53F0\u300D\uFF1A${restingUnits.map((u) => `\u300C${u.name}\u300D`).join("\u3001")} \u83B7\u5F97 +200/+200` : `\u573A\u5730\u300C\u68A6\u4E2D\u821E\u53F0\u300D\uFF1A${nameOf(state, player)} \u573A\u4E0A\u6CA1\u6709\u5904\u4E8E\u4F11\u6B62\u72B6\u6001\u7684\u89D2\u8272`,
      "effect"
    );
  }
  if (!isEnded(state)) {
    for (const pi of [0, 1]) {
      const pl = state.players[pi];
      for (let s = 0; s < pl.units.length; s += 1) {
        const u = pl.units[s];
        if (!u || u.tempLeaveAt === void 0 || state.turnNumber < u.tempLeaveAt) continue;
        pl.units[s] = null;
        if (u.isToken) {
          addLog(state, `\u4E34\u65F6\u5355\u4F4D\u300C${u.name}\u300D\u65F6\u9650\u5DF2\u5230\uFF0C\u9000\u573A\u6D88\u5931\uFF08\u975E\u7834\u574F\uFF09`, "system");
        } else {
          pl.backstage.push({ uid: u.uid, cardId: u.cardId, owner: pi });
          addLog(state, `\u300C${u.name}\u300D\u4E34\u65F6\u767B\u573A\u65F6\u9650\u7ED3\u675F\uFF0C\u9001\u5165\u540E\u53F0\uFF08\u975E\u7834\u574F\uFF0C\u4E0D\u89E6\u53D1\u8C22\u5E55\uFF09`, "system");
        }
      }
    }
  }
  const endHero = HERO_MAP[p.heroId];
  if (!isEnded(state) && endHero?.passiveSkill && p.heroId === "hero_rinne") {
    const restingCount = countRestingAll(state);
    const gain = restingCount * 100;
    addLog(
      state,
      `\u82F1\u96C4\u88AB\u52A8\u300C${endHero.skillName}\u300D\uFF1A\u573A\u4E0A\u4F11\u6B62\u89D2\u8272 ${restingCount} \u4E2A\uFF0C\u6C14\u573A +${gain}\uFF08\u53EF\u8D85\u8FC7\u4E0A\u9650\uFF09`,
      "effect"
    );
    if (gain > 0) addAuraUncapped(state, player, gain, `\u300C${endHero.skillName}\u300D`);
  }
}
function handleEndTurn(state) {
  const err2 = getEndTurnError(state);
  if (err2) return err2;
  const active = state.active;
  triggerEndTurn(state, active);
  if (state.phase === "ended") return null;
  triggerFlashEndTurn(state, active);
  if (isEnded(state)) return null;
  destroyExpiredDurations(state, active);
  if (isEnded(state)) return null;
  state.players[active].instantCopyQueue = [];
  beginTurn(state, other(active), false);
  return null;
}
function dispatch(state, action) {
  if (action.type === "MULLIGAN") return handleMulligan(state, action);
  if (state.phase === "ended") return "\u5BF9\u5C40\u5DF2\u7ECF\u7ED3\u675F";
  if (action.type === "RESOLVE_PENDING") {
    if (state.phase !== "playing") return "\u5F53\u524D\u65E0\u6CD5\u7ED3\u7B97\u6548\u679C";
    return handleResolvePending(state, action);
  }
  if (state.phase === "mulligan") return "\u8BF7\u5148\u5B8C\u6210\u5F00\u5C40\u8C03\u5EA6";
  if (state.pending) return "\u8BF7\u5148\u5B8C\u6210\u5F53\u524D\u6548\u679C\u7684\u9009\u62E9";
  if (state.phase !== "playing") return "\u5F53\u524D\u65E0\u6CD5\u884C\u52A8";
  switch (action.type) {
    case "SUMMON":
      return handleSummon(state, action);
    case "CHANGE_POSITION":
      return handleChangePosition(state, action);
    case "DECLARE_ATTACK":
      return handleDeclareAttack(state, action);
    case "CAST_SPELL":
      return handleCastSpell(state, action);
    case "USE_HERO_SKILL":
      return handleUseHeroSkill(state);
    case "ACTIVATE":
      return handleActivate(state, action);
    case "END_TURN":
      return handleEndTurn(state);
    default:
      return "\u672A\u77E5\u884C\u52A8";
  }
}
function applyAction(state, action) {
  const next = structuredClone(state);
  try {
    const err2 = dispatch(next, action);
    if (err2) return { ok: false, error: err2 };
    syncCheerBuffs(next);
    refreshAkaneOpeningBonus(next);
    return { ok: true, state: next };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : "\u53D1\u751F\u672A\u77E5\u9519\u8BEF" };
  }
}

// src/game/lounge/blackjack.ts
var BJ_PERKS = [
  {
    heroId: "hero_nagisa",
    id: "nagisa_snack",
    name: "\u6696\u5FC3\u52A0\u9910",
    mode: "passive",
    limitLabel: "\u6BCF\u5C40 1 \u6B21 \xB7 \u88AB\u52A8",
    text: "\u4F60\u8981\u724C\u7ED3\u7B97\u540E\u82E5\u672A\u7206\u724C\u4E14\u5F53\u524D\u70B9\u6570\u4F4E\u4E8E 15\uFF0C\u81EA\u52A8\u989D\u5916\u518D\u62BD 1 \u5F20\u724C\uFF08\u52A0\u9910\u62BD\u724C\u82E5\u7206\u724C\u540C\u6837\u6309\u89C4\u5219\u7ED3\u7B97\uFF09\u3002"
  },
  {
    heroId: "hero_rinne",
    id: "rinne_thunder",
    name: "\u96F7\u9E23\u91CA\u653E",
    mode: "active",
    limitLabel: "\u6BCF\u5C40 1 \u6B21 \xB7 \u4E3B\u52A8",
    text: "\u8F6E\u5230\u4F60\u884C\u52A8\u65F6\u4E3B\u52A8\u53D1\u52A8\uFF1A\u5C06\u4F60\u624B\u724C\u4E2D\u70B9\u6570\u6700\u5C0F\u7684\u4E00\u5F20 2\uFF5E9 \u6570\u5B57\u724C\uFF08\u4E0D\u542B\u5C0F\u85CF\u724C\uFF09\u96F7\u66B4\u5F3A\u5316\u4E3A 10\uFF0C\u7ACB\u5373\u91CD\u7B97\u70B9\u6570\u4E0E\u4E0A\u9650\u3002"
  },
  {
    heroId: "hero_mio",
    id: "mio_whisper",
    name: "\u6708\u4E0B\u4F4E\u8BED",
    mode: "active",
    limitLabel: "\u6BCF\u5C40 1 \u6B21 \xB7 \u4E3B\u52A8",
    text: "\u8F6E\u5230\u4F60\u884C\u52A8\u65F6\u4E3B\u52A8\u53D1\u52A8\uFF1A\u5148\u62BD 1 \u5F20\u724C\uFF08\u6B63\u5E38\u7ED3\u7B97\u70B9\u6570\u4E0E\u4E0A\u9650\uFF09\uFF1B\u82E5\u672A\u7206\u724C\u4E14\u672A\u8FBE\u4E0A\u9650\u81EA\u52A8\u505C\u724C\uFF0C\u518D\u4ECE\u624B\u724C\u9009 1 \u5F20\u653E\u5230\u724C\u5806\u5E95\u3002"
  },
  {
    heroId: "hero_kihou",
    id: "kihou_mist",
    name: "\u96FE\u6C14\u5F25\u6F2B",
    mode: "passive",
    limitLabel: "\u5168\u573A\u5149\u73AF \xB7 \u88AB\u52A8",
    text: "\u5176\u4ED6\u5076\u50CF\u6BCF\u6B21\u62BD\u724C\uFF08\u542B\u989D\u5916\u62BD\u724C\uFF09\u65F6\u6CBE\u4E0A 1 \u5C42\u96FE\u6C14\uFF1B\u672C\u5C40\u7ED3\u7B97\u65F6\u672A\u7206\u724C\u8005\u6BCF\u6709 1 \u5C42\u96FE\u6C14\u5C11\u8BA1 1 \u5206\uFF08\u6700\u4F4E\u6263\u81F3 0 \u5206\uFF1B\u96FE\u6C14\u4E0D\u6539\u53D8\u724C\u9762\u70B9\u6570\u4E0E\u7206\u724C\u5224\u5B9A\uFF0C\u81EA\u5DF1\u4E0D\u53D7\u96FE\u6C14\u5F71\u54CD\uFF09\u3002"
  },
  {
    heroId: "hero_akane",
    id: "akane_punch",
    name: "\u6390\u70B9\u6253\u5361",
    mode: "passive",
    limitLabel: "\u6BCF\u5C40\u7ED3\u7B97 \xB7 \u88AB\u52A8",
    text: "\u6BCF\u5C40\u7ED3\u7B97\u672A\u7206\u724C\u65F6\uFF0C\u82E5\u70B9\u6570\u843D\u5728\u300C\u5F53\u524D\u4E0A\u9650 -2 \uFF5E \u5F53\u524D\u4E0A\u9650\u300D\u533A\u95F4\u5185\uFF08\u9ED8\u8BA4 19\uFF5E21 \u70B9\uFF09\uFF0C\u989D\u5916\u83B7\u5F97 3 \u5206\u300C\u5168\u52E4\u5956\u300D\u3002"
  }
];
var BJ_PERK_MAP = Object.fromEntries(
  BJ_PERKS.map((perk) => [perk.heroId, perk])
);
var BJ_UPGRADES = [
  { id: "high_limit", name: "\u9AD8\u4E0A\u9650", text: "\u4F60\u7684\u70B9\u6570\u4E0A\u9650 +5\u3002" },
  { id: "resultism", name: "\u7ED3\u679C\u8BBA", text: "\u6BCF\u6B21\u7ED3\u7B97\u65F6\u82E5\u672A\u7206\u724C\uFF0C\u989D\u5916\u83B7\u5F97 4 \u5206\u3002" },
  {
    id: "small_hide",
    name: "\u5C0F\u85CF\u4E0D\u7B97\u85CF",
    text: "\u6BCF\u6B21\u5171\u540C\u9009\u62E9\u8F6E\u9996\u6B21\u62BD\u5230 2 \u6216 3 \u65F6\u4E0D\u8BA1\u5165\u70B9\u6570\uFF0C\u7ED3\u7B97\u65F6\u628A\u5B83\u7684\u6570\u5B57\u989D\u5916\u52A0\u5230\u5206\u6570\u4E0A\u3002"
  },
  {
    id: "magic_hand",
    name: "\u9B54\u672F\u624B",
    text: "\u6BCF\u8F6E 1 \u6B21\uFF1A\u62BD\u724C\u672A\u7206\u65F6\uFF0C\u53EF\u5C06\u62BD\u5230\u7684\u724C\u6362\u6210 1 \u5F20 7\uFF1B\u82E5\u6362\u540E\u8D85\u4E0A\u9650\u4ECD\u4F1A\u7206\u724C\u3002"
  },
  {
    id: "emergency_brake",
    name: "\u7D27\u6025\u5236\u52A8",
    text: "\u6BCF\u8F6E\u7B2C 1 \u6B21\u7206\u724C\u65F6\uFF0C\u7ACB\u523B\u5C06\u70B9\u6570\u51CF\u534A\u5E76\u505C\u724C\u3002"
  },
  {
    id: "peach_oath",
    name: "\u6843\u56ED\u7ED3\u4E49",
    text: "\u6BCF\u5F53\u4F60\u9009\u62E9\u62BD\u724C\uFF0C\u672C\u8F6E\u6240\u6709\u4EBA\u7684\u70B9\u6570\u4E0A\u9650 +2\uFF08\u53EF\u53E0\u52A0\uFF0C\u8F6E\u672B\u91CD\u7F6E\uFF09\u3002"
  },
  {
    id: "fuse",
    name: "\u4FDD\u9669\u4E1D",
    text: "\u6BCF\u5C40 1 \u6B21\uFF1A\u5F53\u4F60\u7206\u724C\u65F6\uFF0C\u7ACB\u523B\u6539\u4E3A\u6309\u5F53\u524D\u4E0A\u9650 -5 \u505C\u724C\u5E76\u7ED3\u7B97\u3002"
  },
  {
    id: "stand_pat",
    name: "\u89C1\u597D\u5C31\u6536",
    text: "\u672C\u5C40\u6CA1\u6709\u62BD\u8FC7\u724C\u4E14\u672A\u7206\u724C\u65F6\uFF0C\u7ED3\u7B97\u989D\u5916 +5 \u5206\u3002"
  },
  {
    id: "perfectionist",
    name: "\u5B8C\u7F8E\u4E3B\u4E49",
    text: "\u7ED3\u7B97\u65F6\u70B9\u6570\u6070\u597D\u7B49\u4E8E\u5F53\u524D\u4E0A\u9650\u4E14\u672A\u7206\u724C\uFF0C\u989D\u5916 +8 \u5206\u3002"
  },
  {
    id: "hot_streak",
    name: "\u8D8A\u6218\u8D8A\u52C7",
    text: "\u7ED3\u7B97\u65F6\u672C\u5C40\u6BCF\u62BD\u8FC7 1 \u5F20\u724C\u989D\u5916 +1 \u5206\uFF08\u6700\u591A +5 \u5206\uFF09\u3002"
  }
];
var BJ_UPGRADE_MAP = Object.fromEntries(
  BJ_UPGRADES.map((u) => [u.id, u])
);
var BJ_SUITS = ["spades", "hearts", "clubs", "diamonds"];
var BJ_RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
var BJ_SUIT_SYMBOL = {
  spades: "\u2660",
  hearts: "\u2665",
  clubs: "\u2663",
  diamonds: "\u2666"
};
var RANK_ORDER = new Set(BJ_RANKS);
function bjCardLabel(card) {
  return `${BJ_SUIT_SYMBOL[card.suit]}${card.rank}`;
}
function bjCardValue(rank) {
  if (rank === "A") return 11;
  if (rank === "J" || rank === "Q" || rank === "K") return 10;
  return Number(rank);
}
function bjHandValue(cards) {
  let total = 0;
  let aces = 0;
  for (const c of cards) {
    total += bjCardValue(c.rank);
    if (c.rank === "A") aces += 1;
  }
  while (total > 21 && aces > 0) {
    total -= 10;
    aces -= 1;
  }
  return { total, soft: aces > 0 && total <= 21, bust: total > 21 };
}
function bjBankerSeatForRound(round, playerCount) {
  return (Math.max(1, round) - 1) % playerCount;
}
function bjMakeDeck() {
  const deck = [];
  for (const suit of BJ_SUITS) {
    for (const rank of BJ_RANKS) {
      deck.push({ id: `${suit}-${rank}`, suit, rank });
    }
  }
  return deck;
}
function rand2(s) {
  let t = s.rngState = s.rngState + 1831565813 >>> 0;
  t = Math.imul(t ^ t >>> 15, t | 1);
  t ^= t + Math.imul(t ^ t >>> 7, t | 61);
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
}
function shuffledDeck(s) {
  const deck = bjMakeDeck();
  for (let i = deck.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand2(s) * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
function drawCard(s) {
  if (s.deck.length === 0) s.deck = shuffledDeck(s);
  return s.deck.pop();
}
function pushLog(s, text) {
  s.log.push(text);
  if (s.log.length > 120) s.log.splice(0, s.log.length - 120);
}
function seatLabel(s, seat) {
  return seat === s.bankerSeat ? `\u5E84\u5BB6 \u73A9\u5BB6 ${seat + 1}` : `\u73A9\u5BB6 ${seat + 1}`;
}
function bjTurnOrder(state) {
  const n = state.players.length;
  return Array.from({ length: n }, (_, i) => (state.bankerSeat + 1 + i) % n);
}
function bjPlayerLimit(state, player) {
  const high = player.upgrades.filter((u) => u === "high_limit").length;
  return 21 + high * 5 + state.limitBuff;
}
function bjVisibleHand(player) {
  return player.hand.filter((c) => !c.hidden);
}
function bjPlayerTotal(player) {
  if (typeof player.brakeTotal === "number") return player.brakeTotal;
  return bjHandValue(bjVisibleHand(player)).total;
}
function bjHiddenScore(player) {
  return player.hand.filter((c) => c.hidden).reduce((sum, c) => sum + bjCardValue(c.rank), 0);
}
function createBlackjack(heroIds, seed = 1, options = {}) {
  if (heroIds.length < 2 || heroIds.length > 4) {
    throw new Error("21 \u70B9\u652F\u6301 2\u20134 \u4F4D\u73A9\u5BB6");
  }
  const totalRounds = options.totalRounds ?? heroIds.length;
  if (!Number.isInteger(totalRounds) || totalRounds < 1) {
    throw new Error("\u5C40\u6570\u5FC5\u987B\u4E3A\u6B63\u6574\u6570");
  }
  const thinkSeconds = options.thinkSeconds ?? 0;
  if (!Number.isInteger(thinkSeconds) || thinkSeconds < 0) {
    throw new Error("\u601D\u8003\u65F6\u95F4\u5FC5\u987B\u4E3A\u975E\u8D1F\u6574\u6570\u79D2\uFF080 \u8868\u793A\u4E0D\u9650\u65F6\uFF09");
  }
  const normalizedSeed = seed >>> 0 || 1;
  const n = heroIds.length;
  return {
    seed: normalizedSeed,
    rngState: normalizedSeed,
    totalRounds,
    laps: Math.max(1, Math.round(totalRounds / n)),
    thinkSeconds,
    round: 1,
    phase: "ready",
    players: heroIds.map((heroId, seat) => ({
      seat,
      heroId,
      score: 0,
      hand: [],
      status: "idle",
      roundPoints: 0,
      upgrades: [],
      brakeTotal: null,
      usedMagic: false,
      usedBrake: false,
      usedFuse: false,
      hiddenThisRound: false,
      usedPerk: false,
      hitCount: 0,
      mist: 0
    })),
    bankerSeat: bjBankerSeatForRound(1, n),
    deck: [],
    activeSeat: null,
    holeRevealed: false,
    decisionRound: 1,
    acted: Array.from({ length: n }, () => false),
    limitBuff: 0,
    upgradeOffers: {},
    pendingMagic: null,
    perksEnabled: options.perks !== false,
    perkSerial: 0,
    pendingPerk: null,
    log: [`\u7B2C 1 \u5C40 \xB7 \u73A9\u5BB6 1 \u5750\u5E84\uFF1B\u70B9\u51FB\u53D1\u724C\u5F00\u59CB`]
  };
}
function resetRoundFlags(s) {
  s.limitBuff = 0;
  s.acted = s.players.map(() => false);
  for (const p of s.players) {
    p.usedMagic = false;
    p.usedBrake = false;
    p.hiddenThisRound = false;
  }
}
function revealBankerIfNeeded(s, seat) {
  if (seat === s.bankerSeat && !s.holeRevealed) {
    s.holeRevealed = true;
    const banker = s.players[seat];
    const shown = banker.hand.map(bjCardLabel).join(" ");
    pushLog(
      s,
      `\u5E84\u5BB6 \u73A9\u5BB6 ${banker.seat + 1} \u4EAE\u724C\uFF1A${shown}\uFF08${bjPlayerTotal(banker)} \u70B9 / \u4E0A\u9650 ${bjPlayerLimit(
        s,
        banker
      )}\uFF09`
    );
  }
}
function setActive(s, seat) {
  s.activeSeat = seat;
  s.phase = "playing";
  s.pendingMagic = null;
  revealBankerIfNeeded(s, seat);
}
function startDecisionRound(s) {
  s.decisionRound += 1;
  resetRoundFlags(s);
  for (const seat of bjTurnOrder(s)) {
    if (s.players[seat].status === "playing") {
      setActive(s, seat);
      pushLog(s, `\u7B2C ${s.decisionRound} \u6B21\u5171\u540C\u9009\u62E9 \xB7 \u4ECE${seatLabel(s, seat)}\u5F00\u59CB`);
      return;
    }
  }
  settleRound(s);
}
function offerUpgrades(s, player) {
  const pool = BJ_UPGRADES.map((u) => u.id).filter((id) => !player.upgrades.includes(id));
  const shuffled = [...pool];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rand2(s) * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled.slice(0, 3);
}
function enterUpgradePhase(s) {
  s.phase = "upgrade";
  s.activeSeat = null;
  s.pendingMagic = null;
  s.upgradeOffers = {};
  for (const p of s.players) {
    s.upgradeOffers[p.seat] = offerUpgrades(s, p);
  }
  const first = s.players.find((p) => (s.upgradeOffers[p.seat] || []).length > 0);
  if (!first) {
    beginNextRound(s);
    return;
  }
  s.activeSeat = first.seat;
  pushLog(s, `\u7B2C ${s.round} \u5C40\u7ED3\u675F \xB7 \u8FDB\u5165\u5F3A\u5316\u9009\u62E9\uFF08${seatLabel(s, first.seat)}\u5148\u9009\uFF09`);
}
function beginNextRound(s) {
  s.round += 1;
  s.bankerSeat = bjBankerSeatForRound(s.round, s.players.length);
  s.phase = "ready";
  s.activeSeat = null;
  s.holeRevealed = false;
  s.deck = [];
  s.decisionRound = 1;
  s.limitBuff = 0;
  s.acted = s.players.map(() => false);
  s.upgradeOffers = {};
  s.pendingMagic = null;
  for (const p of s.players) {
    p.hand = [];
    p.status = "idle";
    p.roundPoints = 0;
    p.brakeTotal = null;
    p.usedMagic = false;
    p.usedBrake = false;
    p.hiddenThisRound = false;
    p.usedFuse = false;
    p.usedPerk = false;
    p.hitCount = 0;
    p.mist = 0;
  }
  pushLog(s, `\u7B2C ${s.round} \u5C40 \xB7 \u73A9\u5BB6 ${s.bankerSeat + 1} \u5750\u5E84\uFF1B\u70B9\u51FB\u53D1\u724C\u5F00\u59CB`);
}
function settleRound(s) {
  s.holeRevealed = true;
  s.activeSeat = null;
  s.phase = "settled";
  s.pendingMagic = null;
  const parts = [];
  for (const p of s.players) {
    if (p.status === "playing") p.status = "stand";
    const limit = bjPlayerLimit(s, p);
    const total = bjPlayerTotal(p);
    const bust = p.status === "bust" || total > limit;
    const hidden = bjHiddenScore(p);
    const bonusParts = [];
    const penaltyParts = [];
    if (!bust) {
      if (p.upgrades.includes("resultism")) bonusParts.push({ label: "\u7ED3\u679C\u8BBA 4", value: 4 });
      if (p.upgrades.includes("stand_pat") && p.hand.length === 1) {
        bonusParts.push({ label: "\u89C1\u597D\u5C31\u6536 5", value: 5 });
      }
      if (p.upgrades.includes("perfectionist") && total === limit) {
        bonusParts.push({ label: "\u5B8C\u7F8E\u4E3B\u4E49 8", value: 8 });
      }
      if (p.upgrades.includes("hot_streak")) {
        const hits = Math.min(5, Math.max(0, p.hand.length - 1));
        if (hits > 0) bonusParts.push({ label: `\u8D8A\u6218\u8D8A\u52C7 ${hits}`, value: hits });
      }
      if (s.perksEnabled !== false) {
        if (p.heroId === "hero_akane" && total >= limit - 2 && total <= limit) {
          bonusParts.push({ label: "\u6390\u70B9\u6253\u5361 3", value: 3 });
        }
        if (p.heroId !== "hero_kihou" && (p.mist ?? 0) > 0 && s.players.some((x) => x.heroId === "hero_kihou")) {
          penaltyParts.push({ label: "\u96FE\u6C14\u5F25\u6F2B", value: p.mist ?? 0 });
        }
      }
    }
    const bonus = bonusParts.reduce((sum, part) => sum + part.value, 0);
    const penalty = penaltyParts.reduce((sum, part) => sum + part.value, 0);
    const points = bust ? 0 : Math.max(0, total + hidden + bonus - penalty);
    p.roundPoints = points;
    p.score += points;
    if (p.seat === s.bankerSeat && !bust) p.status = "banker";
    const detailParts = [`${total} \u70B9`];
    if (hidden > 0) detailParts.push(`\u5C0F\u85CF +${hidden}`);
    for (const part of bonusParts) detailParts.push(`${part.label} +${part.value}`);
    for (const part of penaltyParts) detailParts.push(`${part.label} -${part.value}`);
    const detail = bust ? "\u7206\u724C 0 \u5206" : `${detailParts.join(" \xB7 ")} = +${points} \u5206`;
    parts.push(`\u73A9\u5BB6 ${p.seat + 1}${p.seat === s.bankerSeat ? "\uFF08\u5E84\u5BB6\uFF09" : ""} ${detail}`);
  }
  pushLog(s, `\u7B2C ${s.round} \u5C40\u7ED3\u7B97\uFF08\u603B\u5206\u7D2F\u8BA1\uFF09\uFF5C${parts.join(" / ")}`);
}
function advanceTurn(s) {
  const from = s.activeSeat ?? s.bankerSeat;
  if (s.activeSeat !== null) s.acted[s.activeSeat] = true;
  const order = bjTurnOrder(s);
  const idx = order.indexOf(from);
  for (let step = 1; step <= order.length; step += 1) {
    const seat = order[(idx + step) % order.length];
    if (!s.acted[seat] && s.players[seat].status === "playing") {
      setActive(s, seat);
      return;
    }
  }
  if (s.players.every((p) => p.status !== "playing")) {
    settleRound(s);
    return;
  }
  startDecisionRound(s);
}
function cloneState(s) {
  return JSON.parse(JSON.stringify(s));
}
var fail = (error) => ({ ok: false, error });
var ok = (state) => ({ ok: true, state });
function resolveBust(s, p, total, limit, fromMagic = false) {
  if (total > limit) {
    if (!fromMagic && p.upgrades.includes("emergency_brake") && !p.usedBrake) {
      const half = Math.floor(total / 2);
      p.usedBrake = true;
      if (half <= limit) {
        p.brakeTotal = half;
        p.status = "stand";
        pushLog(s, `${seatLabel(s, p.seat)} \u7D27\u6025\u5236\u52A8 \xB7 \u70B9\u6570\u51CF\u534A\u4E3A ${half} \u2192 \u672C\u8F6E\u505C\u724C`);
        return;
      }
      pushLog(s, `${seatLabel(s, p.seat)} \u7D27\u6025\u5236\u52A8\u5931\u8D25\uFF08${half} \u70B9\u4ECD\u8D85\u4E0A\u9650 ${limit}\uFF09`);
    }
    if (p.upgrades.includes("fuse") && !p.usedFuse) {
      p.usedFuse = true;
      const rescued = Math.max(0, limit - 5);
      p.brakeTotal = rescued;
      p.status = "stand";
      pushLog(s, `${seatLabel(s, p.seat)} \u4FDD\u9669\u4E1D\u7194\u65AD \xB7 \u6309\u4E0A\u9650 -5\uFF08${rescued} \u5206\uFF09\u505C\u724C\u7ED3\u7B97`);
      return;
    }
    p.status = "bust";
    pushLog(s, `${seatLabel(s, p.seat)} \u7206\u724C\uFF08${total} \u70B9 / \u4E0A\u9650 ${limit}\uFF0C\u672C\u5C40\u8BB0 0 \u5206\uFF09`);
    return;
  }
  if (total === limit) {
    p.status = "stand";
    pushLog(s, `${seatLabel(s, p.seat)} \u8FBE\u5230\u4E0A\u9650 ${limit} \u2192 \u81EA\u52A8\u505C\u724C`);
  }
}
function applyDrawnCard(s, p, card) {
  p.hand.push(card);
  if (p.upgrades.includes("peach_oath")) {
    s.limitBuff += 2;
    pushLog(s, `\u6843\u56ED\u7ED3\u4E49 \xB7 \u672C\u8F6E\u6240\u6709\u4EBA\u4E0A\u9650 +2\uFF08\u5F53\u524D +${s.limitBuff}\uFF09`);
  }
  if (p.upgrades.includes("small_hide") && !p.hiddenThisRound && (card.rank === "2" || card.rank === "3")) {
    card.hidden = true;
    p.hiddenThisRound = true;
    pushLog(s, `${seatLabel(s, p.seat)} \u5C0F\u85CF\u4E0D\u7B97\u85CF \xB7 ${bjCardLabel(card)} \u4E0D\u8BA1\u5165\u70B9\u6570\uFF0C\u7ED3\u7B97\u65F6\u52A0\u5206`);
  }
  if (s.perksEnabled !== false && p.heroId !== "hero_kihou" && s.players.some((x) => x.heroId === "hero_kihou")) {
    p.mist = (p.mist ?? 0) + 1;
    pushLog(
      s,
      `\u96FE\u6C14\u5F25\u6F2B \xB7 ${seatLabel(s, p.seat)} \u6CBE\u4E0A 1 \u5C42\u96FE\u6C14\uFF08\u672C\u5C40\u5171 ${p.mist} \u5C42\uFF0C\u7ED3\u7B97\u6BCF\u5C42 -1 \u5206\uFF09`
    );
  }
}
function tryNagisaSnack(s, p) {
  if (s.perksEnabled === false) return;
  if (p.heroId !== "hero_nagisa" || p.usedPerk || p.status !== "playing") return;
  if (bjPlayerTotal(p) >= 15) return;
  p.usedPerk = true;
  const extra = drawCard(s);
  applyDrawnCard(s, p, extra);
  const total = bjPlayerTotal(p);
  const limit = bjPlayerLimit(s, p);
  if (total >= limit) {
    pushLog(s, `${seatLabel(s, p.seat)} \u6696\u5FC3\u52A0\u9910 \xB7 \u591A\u76DB\u4E00\u52FA\u62BD\u5230 ${bjCardLabel(extra)}\uFF08${total} \u70B9 / \u4E0A\u9650 ${limit}\uFF09`);
    resolveBust(s, p, total, limit);
    return;
  }
  pushLog(
    s,
    `${seatLabel(s, p.seat)} \u6696\u5FC3\u52A0\u9910 \xB7 \u548C\u6CC9\u6E1A\u591A\u76DB\u4E86\u4E00\u52FA\uFF1A\u989D\u5916\u62BD\u5230 ${bjCardLabel(extra)}\uFF08${total} \u70B9 / \u4E0A\u9650 ${limit}\uFF09`
  );
}
function bjActivePerkError(state, seat) {
  if (state.perksEnabled === false) return "\u672C\u684C\u672A\u5F00\u542F\u5076\u50CF\u521D\u59CB\u7279\u957F";
  if (state.phase !== "playing" || state.activeSeat !== seat || seat < 0 || seat >= state.players.length) {
    return "\u53EA\u6709\u8F6E\u5230\u4F60\u884C\u52A8\u65F6\u624D\u80FD\u53D1\u52A8\u4E3B\u52A8\u7279\u957F";
  }
  const p = state.players[seat];
  if (!p || p.status !== "playing") return "\u5F53\u524D\u72B6\u6001\u65E0\u6CD5\u53D1\u52A8\u7279\u957F";
  if (p.heroId !== "hero_rinne" && p.heroId !== "hero_mio") {
    return "\u8FD9\u4F4D\u5076\u50CF\u7684\u521D\u59CB\u7279\u957F\u4E3A\u88AB\u52A8\u6548\u679C\uFF0C\u65E0\u9700\u624B\u52A8\u53D1\u52A8";
  }
  if (p.usedPerk) return `\u300C${BJ_PERK_MAP[p.heroId]?.name ?? "\u7279\u957F"}\u300D\u672C\u5C40\u5DF2\u7ECF\u4F7F\u7528\u8FC7\u4E86`;
  if (p.heroId === "hero_rinne") {
    const hasDigit = p.hand.some(
      (c) => !c.hidden && ["2", "3", "4", "5", "6", "7", "8", "9"].includes(c.rank)
    );
    if (!hasDigit) return "\u624B\u724C\u4E2D\u6CA1\u6709\u53EF\u5F3A\u5316\u4E3A 10 \u7684 2\uFF5E9 \u6570\u5B57\u724C\uFF08\u4E0D\u542B\u5C0F\u85CF\u724C\uFF09";
  }
  return null;
}
function openPerkPending(s, kind, seat, sourceName, options, cards) {
  s.perkSerial = (s.perkSerial ?? 0) + 1;
  s.phase = "perk";
  s.pendingPerk = { kind, seat, serial: s.perkSerial, sourceName, options, cards };
}
function applyBjAction(prev, action) {
  const s = cloneState(prev);
  switch (action.type) {
    case "DEAL": {
      if (s.phase !== "ready") return fail("\u73B0\u5728\u4E0D\u80FD\u53D1\u724C\uFF08\u8BF7\u5148\u7ED3\u7B97\u672C\u5C40\uFF09");
      for (const p of s.players) {
        p.hand = [];
        p.status = "playing";
        p.roundPoints = 0;
        p.brakeTotal = null;
        p.usedFuse = false;
        p.usedPerk = false;
        p.hitCount = 0;
        p.mist = 0;
      }
      s.holeRevealed = false;
      s.activeSeat = null;
      s.deck = shuffledDeck(s);
      s.pendingPerk = null;
      s.decisionRound = 1;
      resetRoundFlags(s);
      for (const p of s.players) p.hand.push(drawCard(s));
      s.phase = "playing";
      pushLog(s, `\u7B2C ${s.round} \u5C40\u53D1\u724C \xB7 \u6BCF\u4EBA 1 \u5F20 \xB7 \u73A9\u5BB6 ${s.bankerSeat + 1} \u5750\u5E84`);
      for (const seat of bjTurnOrder(s)) {
        if (s.players[seat].status === "playing") {
          setActive(s, seat);
          break;
        }
      }
      pushLog(s, `\u7B2C 1 \u6B21\u5171\u540C\u9009\u62E9 \xB7 \u6240\u6709\u5076\u50CF\u5404\u9009\u62E9\u4E00\u6B21\u8981\u724C\u6216\u505C\u724C`);
      return ok(s);
    }
    case "HIT": {
      if (s.phase !== "playing" || s.activeSeat === null) return fail("\u73B0\u5728\u4E0D\u80FD\u8981\u724C");
      const p = s.players[s.activeSeat];
      if (p.status !== "playing") return fail("\u5F53\u524D\u73A9\u5BB6\u65E0\u6CD5\u884C\u52A8");
      if (s.perksEnabled !== false) p.hitCount = (p.hitCount ?? 0) + 1;
      const card = drawCard(s);
      applyDrawnCard(s, p, card);
      const total = bjPlayerTotal(p);
      const limit = bjPlayerLimit(s, p);
      if (total > limit) {
        resolveBust(s, p, total, limit);
        advanceTurn(s);
        return ok(s);
      }
      if (total === limit) {
        pushLog(s, `${seatLabel(s, p.seat)} \u8981\u724C \xB7 ${bjCardLabel(card)} \u2192 \u8FBE\u5230\u4E0A\u9650 ${limit}`);
        resolveBust(s, p, total, limit);
        advanceTurn(s);
        return ok(s);
      }
      pushLog(s, `${seatLabel(s, p.seat)} \u8981\u724C \xB7 ${bjCardLabel(card)}\uFF08${total} \u70B9 / \u4E0A\u9650 ${limit}\uFF09`);
      if (p.upgrades.includes("magic_hand") && !p.usedMagic && card.rank !== "7") {
        p.usedMagic = true;
        s.phase = "magic";
        s.pendingMagic = { seat: p.seat, cardId: card.id };
        pushLog(s, `${seatLabel(s, p.seat)} \u9B54\u672F\u624B\uFF1A\u53EF\u5C06 ${bjCardLabel(card)} \u6362\u6210 1 \u5F20 7`);
        return ok(s);
      }
      tryNagisaSnack(s, p);
      advanceTurn(s);
      return ok(s);
    }
    case "MAGIC_REPLACE": {
      if (s.phase !== "magic" || !s.pendingMagic) return fail("\u73B0\u5728\u6CA1\u6709\u5F85\u5904\u7406\u7684\u9B54\u672F\u624B");
      const p = s.players[s.pendingMagic.seat];
      const card = p.hand.find((c) => c.id === s.pendingMagic?.cardId);
      if (!card) return fail("\u627E\u4E0D\u5230\u5F85\u66FF\u6362\u7684\u724C");
      card.rank = "7";
      card.hidden = false;
      const total = bjPlayerTotal(p);
      const limit = bjPlayerLimit(s, p);
      pushLog(s, `${seatLabel(s, p.seat)} \u9B54\u672F\u624B \xB7 \u66FF\u6362\u4E3A \u26607\uFF08${total} \u70B9 / \u4E0A\u9650 ${limit}\uFF09`);
      s.pendingMagic = null;
      s.phase = "playing";
      if (total > limit) {
        resolveBust(s, p, total, limit, true);
      } else if (total === limit) {
        resolveBust(s, p, total, limit);
      }
      tryNagisaSnack(s, p);
      advanceTurn(s);
      return ok(s);
    }
    case "MAGIC_KEEP": {
      if (s.phase !== "magic" || !s.pendingMagic) return fail("\u73B0\u5728\u6CA1\u6709\u5F85\u5904\u7406\u7684\u9B54\u672F\u624B");
      const p = s.players[s.pendingMagic.seat];
      pushLog(s, `${seatLabel(s, p.seat)} \u9B54\u672F\u624B \xB7 \u4FDD\u7559\u539F\u724C`);
      s.pendingMagic = null;
      s.phase = "playing";
      tryNagisaSnack(s, p);
      advanceTurn(s);
      return ok(s);
    }
    case "STAND": {
      if (s.phase !== "playing" || s.activeSeat === null) return fail("\u73B0\u5728\u4E0D\u80FD\u505C\u724C");
      const p = s.players[s.activeSeat];
      if (p.status !== "playing") return fail("\u5F53\u524D\u73A9\u5BB6\u65E0\u6CD5\u884C\u52A8");
      p.status = "stand";
      pushLog(s, `${seatLabel(s, p.seat)} \u505C\u724C\uFF08${bjPlayerTotal(p)} \u70B9\uFF09`);
      advanceTurn(s);
      return ok(s);
    }
    case "TIMEOUT": {
      if (s.thinkSeconds <= 0) return fail("\u672C\u684C\u672A\u5F00\u542F\u884C\u52A8\u601D\u8003\u65F6\u95F4\u5012\u8BA1\u65F6");
      if (s.phase === "magic" && s.pendingMagic) {
        s.pendingMagic = null;
        s.phase = "playing";
        pushLog(s, `\u601D\u8003\u65F6\u95F4\u5230 \xB7 \u9B54\u672F\u624B\u81EA\u52A8\u4FDD\u7559\u539F\u724C`);
        advanceTurn(s);
        return ok(s);
      }
      if (s.phase === "perk" && s.pendingPerk) {
        const first = s.pendingPerk.options[0];
        if (!first) return fail("\u6CA1\u6709\u53EF\u81EA\u52A8\u9009\u62E9\u7684\u7279\u957F\u9009\u9879");
        pushLog(s, `\u601D\u8003\u65F6\u95F4\u5230 \xB7 \u7279\u957F\u9009\u62E9\u81EA\u52A8\u5904\u7406\u7B2C\u4E00\u9879`);
        return applyBjAction(s, { type: "PERK_CHOICE", choice: first });
      }
      if (s.phase === "upgrade" && s.activeSeat !== null) {
        const offers = s.upgradeOffers[s.activeSeat] || [];
        if (offers.length === 0) return fail("\u6CA1\u6709\u53EF\u9009\u5F3A\u5316");
        return applyBjAction(s, { type: "PICK_UPGRADE", id: offers[0] });
      }
      if (s.phase !== "playing" || s.activeSeat === null) return fail("\u73B0\u5728\u4E0D\u80FD\u7ED3\u7B97\u601D\u8003\u8D85\u65F6");
      const p = s.players[s.activeSeat];
      if (p.status !== "playing") return fail("\u5F53\u524D\u73A9\u5BB6\u65E0\u6CD5\u884C\u52A8");
      p.status = "stand";
      pushLog(s, `${seatLabel(s, p.seat)} \u601D\u8003\u65F6\u95F4\u5230 \xB7 \u81EA\u52A8\u505C\u724C\uFF08${bjPlayerTotal(p)} \u70B9\uFF09`);
      advanceTurn(s);
      return ok(s);
    }
    case "PICK_UPGRADE": {
      if (s.phase !== "upgrade" || s.activeSeat === null) return fail("\u73B0\u5728\u4E0D\u80FD\u9009\u62E9\u5F3A\u5316");
      const p = s.players[s.activeSeat];
      const offers = s.upgradeOffers[p.seat] || [];
      if (!offers.includes(action.id)) return fail("\u8FD9\u4E2A\u5F3A\u5316\u4E0D\u5728\u4F60\u7684\u53EF\u9009\u5217\u8868\u4E2D");
      p.upgrades.push(action.id);
      s.upgradeOffers[p.seat] = [];
      pushLog(s, `${seatLabel(s, p.seat)} \u9009\u62E9\u5F3A\u5316\uFF1A${BJ_UPGRADE_MAP[action.id].name}`);
      const next = s.players.find((x) => (s.upgradeOffers[x.seat] || []).length > 0);
      if (next) {
        s.activeSeat = next.seat;
        pushLog(s, `\u4E0B\u4E00\u4F4D\u5F3A\u5316\u9009\u62E9\uFF1A${seatLabel(s, next.seat)}`);
      } else {
        beginNextRound(s);
      }
      return ok(s);
    }
    case "NEXT_ROUND": {
      if (s.phase !== "settled") return fail("\u672C\u5C40\u5C1A\u672A\u7ED3\u7B97");
      if (s.round >= s.totalRounds) return fail(`\u5DF2\u5B8C\u6210\u5168\u90E8 ${s.totalRounds} \u5C40`);
      if (s.round % s.players.length === 0) {
        enterUpgradePhase(s);
        return ok(s);
      }
      beginNextRound(s);
      return ok(s);
    }
    case "USE_PERK": {
      const seat = s.activeSeat ?? -1;
      const err2 = bjActivePerkError(s, seat);
      if (err2) return fail(err2);
      const p = s.players[seat];
      p.usedPerk = true;
      if (p.heroId === "hero_rinne") {
        const candidates = p.hand.filter(
          (c) => !c.hidden && ["2", "3", "4", "5", "6", "7", "8", "9"].includes(c.rank)
        );
        let target = candidates[0];
        for (const c of candidates) {
          if (bjCardValue(c.rank) < bjCardValue(target.rank)) target = c;
        }
        const beforeLabel = bjCardLabel(target);
        target.rank = "10";
        const total = bjPlayerTotal(p);
        const limit = bjPlayerLimit(s, p);
        pushLog(
          s,
          `${seatLabel(s, p.seat)} \u96F7\u9E23\u91CA\u653E \xB7 \u5929\u9699\u51DB\u97F3\u5C06 ${beforeLabel} \u96F7\u66B4\u5F3A\u5316\u4E3A 10\uFF01\uFF08\u5F53\u524D ${total} \u70B9 / \u4E0A\u9650 ${limit}\uFF09`
        );
        if (total >= limit) {
          resolveBust(s, p, total, limit);
          advanceTurn(s);
        }
        return ok(s);
      }
      if (p.heroId === "hero_mio") {
        const card = drawCard(s);
        applyDrawnCard(s, p, card);
        const total = bjPlayerTotal(p);
        const limit = bjPlayerLimit(s, p);
        if (total >= limit) {
          pushLog(
            s,
            `${seatLabel(s, p.seat)} \u6708\u4E0B\u4F4E\u8BED \xB7 \u62BD\u5F97 ${bjCardLabel(card)}\uFF08${total} \u70B9 / \u4E0A\u9650 ${limit}\uFF09`
          );
          resolveBust(s, p, total, limit);
          advanceTurn(s);
          return ok(s);
        }
        pushLog(
          s,
          `${seatLabel(s, p.seat)} \u6708\u4E0B\u4F4E\u8BED \xB7 \u6708\u57CE\u6FAA\u4F4E\u8BED\u540E\u62BD\u5230 ${bjCardLabel(card)}\uFF08\u5F53\u524D ${total} \u70B9\uFF09\uFF0C\u9009\u62E9 1 \u5F20\u624B\u724C\u653E\u56DE\u724C\u5806\u5E95`
        );
        openPerkPending(
          s,
          "mio_discard",
          seat,
          "\u6708\u4E0B\u4F4E\u8BED",
          p.hand.map((_, i) => String(i))
        );
        return ok(s);
      }
      return ok(s);
    }
    case "PERK_CHOICE": {
      if (s.phase !== "perk" || !s.pendingPerk) return fail("\u73B0\u5728\u6CA1\u6709\u5F85\u9009\u62E9\u7684\u5076\u50CF\u7279\u957F");
      const pend = s.pendingPerk;
      if (s.activeSeat !== pend.seat) return fail("\u53EA\u80FD\u7531\u5F53\u524D\u73A9\u5BB6\u9009\u62E9\u81EA\u5DF1\u7684\u7279\u957F\u6548\u679C");
      if (!pend.options.includes(action.choice)) return fail("\u65E0\u6548\u7684\u7279\u957F\u9009\u9879");
      const p = s.players[pend.seat];
      s.pendingPerk = null;
      s.phase = "playing";
      const idx = Number(action.choice);
      if (!Number.isInteger(idx) || idx < 0 || idx >= p.hand.length) return fail("\u8981\u653E\u56DE\u7684\u624B\u724C\u4E0D\u5B58\u5728");
      const [removed] = p.hand.splice(idx, 1);
      delete removed.hidden;
      s.deck.unshift(removed);
      pushLog(
        s,
        `\u6708\u4E0B\u4F4E\u8BED \xB7 ${seatLabel(s, p.seat)} \u628A ${bjCardLabel(removed)} \u653E\u56DE\u724C\u5806\u5E95\uFF08\u5F53\u524D ${bjPlayerTotal(p)} \u70B9 / \u4E0A\u9650 ${bjPlayerLimit(s, p)}\uFF09`
      );
      advanceTurn(s);
      return ok(s);
    }
  }
}

// src/net/redact.ts
var HIDDEN_CARD_ID = "__hidden__";
function hiddenCard(owner, index) {
  return { uid: `hidden-${owner}-${index}`, cardId: HIDDEN_CARD_ID, owner };
}
function clone(value) {
  return JSON.parse(JSON.stringify(value));
}
function redactGame(state, viewSeat, spectator = false) {
  const next = clone(state);
  for (const seat of [0, 1]) {
    if (!spectator && seat === viewSeat) continue;
    const p = next.players[seat];
    p.hand = p.hand.map((_, i) => hiddenCard(seat, i));
    p.deck = p.deck.map((_, i) => hiddenCard(seat, i));
  }
  if (next.pending && (spectator || next.pending.player !== viewSeat)) {
    next.pending = null;
  }
  return next;
}
function redactBlackjack(state, viewSeat) {
  const next = clone(state);
  next.deck = [];
  if (!next.holeRevealed) {
    const banker = next.players[next.bankerSeat];
    if (banker && banker.hand.length > 0) {
      banker.hand[0] = { id: "hidden", suit: "spades", rank: "A" };
    }
    next.hiddenHole = true;
  }
  if (next.pendingPerk && (viewSeat === void 0 || viewSeat !== next.pendingPerk.seat)) {
    next.pendingPerk = { ...next.pendingPerk, cards: void 0 };
  }
  const offers = next.upgradeOffers || {};
  for (const key of Object.keys(offers)) {
    if (viewSeat === void 0 || Number(key) !== viewSeat) offers[Number(key)] = [];
  }
  next.upgradeOffers = offers;
  return next;
}
function hashPayload(value) {
  return fnv1a(JSON.stringify(value));
}

// server/rooms.ts
var MAX_NAME = 16;
function sanitizeName(raw, fallback = "\u89C2\u4F17") {
  const text = (raw ?? "").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, MAX_NAME);
  return text || fallback;
}
function clampInt(value, min, max, fallback) {
  const n = typeof value === "number" ? Math.floor(value) : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}
function normalizeConfig(mode, raw) {
  if (mode === "duel") {
    return {
      turnSeconds: clampInt(raw?.turnSeconds, 0, 300, DEFAULT_DUEL_CONFIG.turnSeconds)
    };
  }
  return {
    laps: clampInt(raw?.laps, 1, 3, DEFAULT_BJ_CONFIG.laps),
    thinkSeconds: clampInt(raw?.thinkSeconds, 0, 60, DEFAULT_BJ_CONFIG.thinkSeconds),
    maxSeats: clampInt(raw?.maxSeats, 2, 4, DEFAULT_BJ_CONFIG.maxSeats)
  };
}
function normalizeDeck(heroId, deck) {
  if (deck && validateDeck(heroId, deck).ok) return [...deck];
  return buildDemoDeck(heroId);
}
var Room = class {
  code;
  mode;
  createdAt;
  config;
  hostSeat = 0;
  phase = "lobby";
  players = [];
  spectators = [];
  state = null;
  seq = 0;
  engineSeatBySeat = [];
  turnStartedAt = 0;
  turnKey = "";
  warned = false;
  replay = null;
  lastActivity;
  onEnd;
  constructor(code, mode, config, now) {
    this.code = code;
    this.mode = mode;
    this.config = config;
    this.createdAt = now;
    this.lastActivity = now;
  }
  // ── 座位管理 ────────────────────────────────────────────────
  addPlayer(input) {
    if (this.phase !== "lobby") return null;
    const limit = this.mode === "duel" ? 2 : this.config.maxSeats ?? 4;
    let seat = input.seat ?? 0;
    if (input.seat === void 0) {
      while (seat < limit && this.players.some((p) => p.seat === seat)) seat += 1;
    }
    if (seat >= limit || this.players.some((p) => p.seat === seat)) return null;
    const heroId = HERO_MAP[input.heroId] ? input.heroId : Object.keys(HERO_MAP)[0];
    const player = {
      seat,
      token: input.token,
      name: sanitizeName(input.name, `\u73A9\u5BB6 ${seat + 1}`),
      heroId,
      deck: normalizeDeck(heroId, input.deck),
      deckName: (input.deckName ?? "").slice(0, 24),
      ready: false,
      online: true,
      lastSeen: input.now
    };
    this.players.push(player);
    this.players.sort((a, b) => a.seat - b.seat);
    this.lastActivity = input.now;
    return player;
  }
  findPlayer(token) {
    return this.players.find((p) => p.token === token);
  }
  addSpectator(token, name, now) {
    const spec = {
      id: token,
      token,
      name: sanitizeName(name, "\u89C2\u4F17"),
      online: true,
      lastSeen: now
    };
    this.spectators.push(spec);
    if (this.spectators.length > 8) this.spectators.shift();
    return spec;
  }
  findSpectator(token) {
    return this.spectators.find((s) => s.token === token);
  }
  markPlayerOnline(seat, online, now) {
    const p = this.players.find((x) => x.seat === seat);
    if (!p || p.online === online) return [];
    p.online = online;
    p.lastSeen = now;
    return [{ to: "all", msg: { t: "peer", seat, online } }, ...this.roomOut()];
  }
  markSpectatorOnline(token, online, now) {
    const s = this.spectators.find((x) => x.token === token);
    if (!s) return [];
    s.online = online;
    s.lastSeen = now;
    return this.roomOut();
  }
  removePlayer(seat) {
    if (this.phase !== "lobby") return [];
    this.players = this.players.filter((p) => p.seat !== seat);
    if (this.hostSeat === seat && this.players.length > 0) {
      this.hostSeat = this.players[0].seat;
    }
    return this.roomOut();
  }
  // ── 快照 ───────────────────────────────────────────────────
  snapshot() {
    const players = this.players.map((p) => ({
      seat: p.seat,
      name: p.name,
      heroId: p.heroId,
      deckName: p.deckName,
      ready: p.ready,
      online: p.online
    }));
    return {
      code: this.code,
      mode: this.mode,
      hostSeat: this.hostSeat,
      phase: this.phase,
      config: this.config,
      players,
      spectatorCount: this.spectators.filter((s) => s.online).length
    };
  }
  roomOut() {
    return [{ to: "all", msg: { t: "room", room: this.snapshot() } }];
  }
  // ── 开局 ───────────────────────────────────────────────────
  start(seat, seed, now) {
    if (seat !== this.hostSeat) return err(seat, "\u53EA\u6709\u623F\u4E3B\u53EF\u4EE5\u5F00\u59CB");
    if (this.phase !== "lobby") return err(seat, "\u5BF9\u5C40\u5DF2\u7ECF\u5F00\u59CB");
    if (this.players.length < 2) {
      return err(seat, this.mode === "duel" ? "\u9700\u8981 2 \u4F4D\u73A9\u5BB6" : "\u81F3\u5C11\u9700\u8981 2 \u4F4D\u73A9\u5BB6");
    }
    return this.begin(seed, now);
  }
  begin(seed, now) {
    this.players.forEach((p) => {
      p.deck = normalizeDeck(p.heroId, p.deck);
    });
    if (this.mode === "duel") {
      const first = decideFirstSeat(seed);
      this.engineSeatBySeat = this.players.map((p) => p.seat === 0 ? first : 1 - first);
      const heroByEngine = ["", ""];
      const deckByEngine = [[], []];
      for (const p of this.players) {
        const e = this.engineSeatBySeat[p.seat];
        heroByEngine[e] = p.heroId;
        deckByEngine[e] = p.deck;
      }
      try {
        this.state = createGame(heroByEngine, seed, deckByEngine);
      } catch (e) {
        return err(this.hostSeat, `\u65E0\u6CD5\u5F00\u5C40\uFF1A${e.message}`);
      }
      this.replay = {
        code: this.code,
        mode: "duel",
        startedAt: now,
        endedAt: null,
        seed,
        heroes: [...heroByEngine],
        decks: [deckByEngine[0].slice(), deckByEngine[1].slice()],
        config: this.config,
        actions: []
      };
    } else {
      const n = this.players.length;
      const laps = clampInt(this.config.laps, 1, 3, 1);
      this.engineSeatBySeat = this.players.map((p) => p.seat);
      try {
        this.state = createBlackjack(
          this.players.map((p) => p.heroId),
          seed,
          {
            totalRounds: n * laps,
            thinkSeconds: this.config.thinkSeconds ?? 0
          }
        );
      } catch (e) {
        return err(this.hostSeat, `\u65E0\u6CD5\u5F00\u5C40\uFF1A${e.message}`);
      }
      this.replay = {
        code: this.code,
        mode: "blackjack",
        startedAt: now,
        endedAt: null,
        seed,
        heroes: this.players.map((p) => p.heroId),
        decks: [],
        config: this.config,
        actions: []
      };
    }
    this.phase = "playing";
    this.seq += 1;
    this.turnStartedAt = now;
    this.warned = false;
    this.turnKey = this.computeTurnKey();
    this.lastActivity = now;
    return [...this.roomOut(), ...this.startedOut(now)];
  }
  startedOut(now) {
    const outs = [];
    const state = this.state;
    if (!state) return outs;
    for (const p of this.players) {
      const engineSeat = this.engineSeatBySeat[p.seat] ?? 0;
      const view = this.mode === "duel" ? redactGame(state, engineSeat) : redactBlackjack(state, p.seat);
      outs.push({
        to: p.seat,
        msg: {
          t: "started",
          mode: this.mode,
          code: this.code,
          seat: p.seat,
          engineSeat,
          state: view,
          remainingMs: this.remainingMs(now)
        }
      });
    }
    if (this.mode === "duel") {
      outs.push({
        to: "spec",
        msg: {
          t: "started",
          mode: this.mode,
          code: this.code,
          seat: "spec",
          engineSeat: 0,
          state: redactGame(state, 0, true),
          remainingMs: this.remainingMs(now)
        }
      });
    } else {
      outs.push({
        to: "spec",
        msg: {
          t: "started",
          mode: this.mode,
          code: this.code,
          seat: "spec",
          engineSeat: 0,
          state: redactBlackjack(state),
          remainingMs: this.remainingMs(now)
        }
      });
    }
    return outs;
  }
  // ── 行动 ───────────────────────────────────────────────────
  handle(seat, msg, now) {
    const player = this.players.find((p) => p.seat === seat);
    if (!player) return [];
    player.lastSeen = now;
    this.lastActivity = now;
    switch (msg.t) {
      case "setHero": {
        if (this.phase !== "lobby") return err(seat, "\u5BF9\u5C40\u5DF2\u5F00\u59CB\uFF0C\u4E0D\u80FD\u66F4\u6362");
        if (HERO_MAP[msg.heroId]) player.heroId = msg.heroId;
        player.deck = normalizeDeck(player.heroId, msg.deck);
        player.deckName = (msg.deckName ?? "").slice(0, 24);
        player.ready = false;
        return this.roomOut();
      }
      case "ready": {
        if (this.phase !== "lobby") return [];
        player.ready = msg.ready === true;
        return this.roomOut();
      }
      case "start":
        return this.start(seat, Math.floor(Math.random() * 4294967295) || 1, now);
      case "action":
        return this.action(seat, msg.action, now);
      case "rematch":
        if (seat !== this.hostSeat) return err(seat, "\u53EA\u6709\u623F\u4E3B\u53EF\u4EE5\u518D\u5F00\u4E00\u5C40");
        if (this.phase !== "ended") return err(seat, "\u5F53\u524D\u724C\u5C40\u8FD8\u6CA1\u7ED3\u675F");
        return this.begin(Math.floor(Math.random() * 4294967295) || 1, now);
      case "leave": {
        if (this.phase === "lobby") return this.removePlayer(seat);
        return [];
      }
      default:
        return [];
    }
  }
  action(seat, action, now) {
    if (this.phase !== "playing" || !this.state) return err(seat, "\u5BF9\u5C40\u4E0D\u5728\u8FDB\u884C\u4E2D");
    if (this.mode === "duel") {
      return this.duelAction(seat, action, now);
    }
    return this.bjAction(seat, action, now);
  }
  duelAction(seat, action, now) {
    const state = this.state;
    const engineSeat = this.engineSeatBySeat[seat] ?? -1;
    if (engineSeat !== 0 && engineSeat !== 1) return err(seat, "\u5EA7\u4F4D\u6620\u5C04\u5F02\u5E38");
    if (state.phase === "mulligan") {
      const info = getMulliganInfo(state);
      if (!info || info.player !== engineSeat) return err(seat, "\u8FD8\u6CA1\u8F6E\u5230\u4F60\u8C03\u5EA6");
    } else {
      if (state.phase !== "playing") return err(seat, "\u5BF9\u5C40\u5DF2\u7ED3\u675F");
      if (state.active !== engineSeat) return err(seat, "\u8FD8\u6CA1\u8F6E\u5230\u4F60\u884C\u52A8");
      if (state.pending && state.pending.player !== engineSeat) {
        return err(seat, "\u8BF7\u7B49\u5F85\u5BF9\u624B\u5B8C\u6210\u9009\u62E9");
      }
    }
    const res = applyAction(state, action);
    if (!res.ok) return err(seat, res.error);
    this.state = res.state;
    this.replay?.actions.push(action);
    this.afterStateChange(now);
    if (res.state.phase === "ended") {
      this.finish(now, duelSummary(res.state));
    }
    return this.broadcastState(now);
  }
  bjAction(seat, action, now) {
    const state = this.state;
    if (action.type === "DEAL" || action.type === "NEXT_ROUND") {
      if (seat !== this.hostSeat) return err(seat, "\u7B49\u5F85\u623F\u4E3B\u64CD\u4F5C");
    } else if (action.type === "TIMEOUT") {
      return [];
    } else if (action.type === "PICK_UPGRADE") {
      if (state.phase !== "upgrade" || state.activeSeat !== seat) {
        return err(seat, "\u8FD8\u6CA1\u8F6E\u5230\u4F60\u9009\u62E9\u5F3A\u5316");
      }
    } else if (action.type === "MAGIC_REPLACE" || action.type === "MAGIC_KEEP") {
      if (state.phase !== "magic" || state.pendingMagic?.seat !== seat) {
        return err(seat, "\u73B0\u5728\u6CA1\u6709\u5F85\u5904\u7406\u7684\u9B54\u672F\u624B");
      }
    } else if (action.type === "PERK_CHOICE") {
      if (state.phase !== "perk" || state.pendingPerk?.seat !== seat) {
        return err(seat, "\u73B0\u5728\u6CA1\u6709\u7B49\u5F85\u4F60\u9009\u62E9\u7684\u5076\u50CF\u7279\u957F");
      }
    } else {
      if (state.activeSeat !== seat) return err(seat, "\u8FD8\u6CA1\u8F6E\u5230\u4F60\u884C\u52A8");
    }
    const res = applyBjAction(state, action);
    if (!res.ok) return err(seat, res.error);
    this.state = res.state;
    this.replay?.actions.push(action);
    this.afterStateChange(now);
    if (res.state.phase === "settled" && res.state.round >= res.state.totalRounds) {
      this.finish(now, bjSummary(res.state));
    }
    return this.broadcastState(now);
  }
  afterStateChange(now) {
    const key = this.computeTurnKey();
    if (key !== this.turnKey) {
      this.turnKey = key;
      this.turnStartedAt = now;
      this.warned = false;
    }
    this.seq += 1;
  }
  computeTurnKey() {
    if (!this.state) return "";
    if (this.mode === "duel") {
      const s2 = this.state;
      const step = getMulliganInfo(s2)?.stepIndex ?? -1;
      return `${s2.phase}:${s2.active}:${s2.turnNumber}:${s2.pending?.player ?? -1}:${step}`;
    }
    const s = this.state;
    return `${s.phase}:${s.round}:${s.decisionRound}:${s.activeSeat ?? -1}:${s.pendingPerk?.serial ?? 0}`;
  }
  finish(now, summary) {
    this.phase = "ended";
    if (this.replay) {
      this.replay.endedAt = now;
      this.onEnd?.(this.replay);
    }
    this.lastActivity = now;
    void summary;
  }
  // ── 广播 ───────────────────────────────────────────────────
  broadcastState(now) {
    const outs = [];
    const state = this.state;
    if (!state) return outs;
    const remainingMs = this.remainingMs(now);
    if (this.mode === "duel") {
      for (const p of this.players) {
        const engineSeat = this.engineSeatBySeat[p.seat] ?? 0;
        const view = redactGame(state, engineSeat);
        outs.push({
          to: p.seat,
          msg: {
            t: "state",
            mode: "duel",
            seq: this.seq,
            hash: hashPayload(view),
            state: view,
            remainingMs
          }
        });
      }
      const spec = redactGame(state, 0, true);
      outs.push({
        to: "spec",
        msg: {
          t: "state",
          mode: "duel",
          seq: this.seq,
          hash: hashPayload(spec),
          state: spec,
          remainingMs
        }
      });
    } else {
      for (const p of this.players) {
        const view = redactBlackjack(state, p.seat);
        outs.push({
          to: p.seat,
          msg: {
            t: "state",
            mode: "blackjack",
            seq: this.seq,
            hash: hashPayload(view),
            state: view,
            remainingMs
          }
        });
      }
      const spec = redactBlackjack(state);
      outs.push({
        to: "spec",
        msg: {
          t: "state",
          mode: "blackjack",
          seq: this.seq,
          hash: hashPayload(spec),
          state: spec,
          remainingMs
        }
      });
    }
    return outs;
  }
  remainingMs(now) {
    if (!this.state || this.phase !== "playing") return 0;
    if (this.mode === "duel") {
      const limit2 = (this.config.turnSeconds ?? 0) * 1e3;
      if (limit2 <= 0) return 0;
      return Math.max(0, limit2 - (now - this.turnStartedAt));
    }
    const s = this.state;
    const limit = (s.thinkSeconds ?? 0) * 1e3;
    const timed = s.phase === "playing" || s.phase === "magic" || s.phase === "upgrade" || s.phase === "perk";
    if (limit <= 0 || !timed || s.activeSeat === null) return 0;
    return Math.max(0, limit - (now - this.turnStartedAt));
  }
  // ── 计时与判负 ─────────────────────────────────────────────
  tick(now) {
    if (this.phase !== "playing" || !this.state) return [];
    if (this.mode === "duel") {
      const limit2 = (this.config.turnSeconds ?? 0) * 1e3;
      if (limit2 <= 0) return [];
      const left = limit2 - (now - this.turnStartedAt);
      if (left <= 0) {
        return this.forfeit(now);
      }
      if (!this.warned && left <= 6e4) {
        this.warned = true;
        return [{ to: "all", msg: { t: "warn", message: "\u672C\u56DE\u5408\u8FD8\u5269 60 \u79D2\uFF0C\u8D85\u65F6\u5C06\u5224\u8D1F\u3002" } }];
      }
      return [];
    }
    const s = this.state;
    const limit = (s.thinkSeconds ?? 0) * 1e3;
    const timed = s.phase === "playing" || s.phase === "magic" || s.phase === "upgrade" || s.phase === "perk";
    if (limit <= 0 || !timed || s.activeSeat === null) return [];
    if (now - this.turnStartedAt < limit) return [];
    const res = applyBjAction(s, { type: "TIMEOUT" });
    if (!res.ok) return [];
    this.state = res.state;
    this.replay?.actions.push({ type: "TIMEOUT" });
    this.afterStateChange(now);
    const outs = this.broadcastState(now);
    if (res.state.phase === "settled" && res.state.round >= res.state.totalRounds) {
      this.finish(now, bjSummary(res.state));
    }
    return outs;
  }
  forfeit(now) {
    const state = this.state;
    if (!state || state.phase === "ended") return [];
    const next = JSON.parse(JSON.stringify(state));
    const loser = next.active;
    next.phase = "ended";
    next.winner = loser === 0 ? 1 : 0;
    next.pending = null;
    next.log.push({
      id: next.nextLogId++,
      turn: next.turnNumber,
      text: "\u5BF9\u624B\u8D85\u65F6\u672A\u884C\u52A8\uFF0C\u672C\u5C40\u5224\u8D1F\u3002",
      tone: "system"
    });
    this.state = next;
    this.seq += 1;
    this.finish(now, duelSummary(next));
    return this.broadcastState(now);
  }
};
function duelSummary(state) {
  if (state.winner === null) return "\u5BF9\u5C40\u7ED3\u675F";
  const heroId = state.players[state.winner].heroId;
  return `\u80DC\u8005\uFF1A${HERO_MAP[heroId]?.name ?? heroId}`;
}
function bjSummary(state) {
  const best = state.players.reduce((a, b) => b.score > a.score ? b : a, state.players[0]);
  return `\u603B\u5206\u6700\u9AD8\uFF1A${HERO_MAP[best.heroId]?.name ?? best.heroId}\uFF08${best.score} \u5206\uFF09`;
}
function err(to, message) {
  return [{ to, msg: { t: "error", code: "bad-request", message } }];
}
function roomHasOnline(room) {
  return room.players.some((p) => p.online) || room.spectators.some((s) => s.online);
}

// server/index.ts
function parseArgs(argv) {
  const get = (name, fallback) => {
    const i = argv.indexOf(`--${name}`);
    return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
  };
  return {
    port: Number(get("port", process.env.PORT ?? "8787")) || 8787,
    host: get("host", "0.0.0.0"),
    dist: import_node_path.default.resolve(get("dist", "dist")),
    replays: import_node_path.default.resolve(get("replays", "\u56DE\u653E"))
  };
}
var args = parseArgs(process.argv.slice(2));
var MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".ogg": "audio/ogg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8"
};
function replayDir() {
  import_node_fs.default.mkdirSync(args.replays, { recursive: true });
  return args.replays;
}
function saveReplay(replay) {
  try {
    const dir = replayDir();
    const name = `${replay.code}-${replay.endedAt ?? Date.now()}.json`;
    import_node_fs.default.writeFileSync(import_node_path.default.join(dir, name), JSON.stringify(replay, null, 2), "utf8");
    console.log(`[replay] ${name}`);
  } catch (e) {
    console.error("[replay] \u5199\u5165\u5931\u8D25", e);
  }
}
function listReplays() {
  try {
    const dir = replayDir();
    return import_node_fs.default.readdirSync(dir).filter((f) => f.endsWith(".json")).map((file) => {
      const [code, stamp] = file.replace(/\.json$/, "").split("-");
      return { code, file, endedAt: Number(stamp) || 0, mode: "" };
    }).sort((a, b) => b.endedAt - a.endedAt).slice(0, 30);
  } catch {
    return [];
  }
}
function findReplay(code) {
  const dir = replayDir();
  try {
    const files = import_node_fs.default.readdirSync(dir).filter((f) => f.startsWith(`${code}-`) && f.endsWith(".json")).sort().reverse();
    if (files.length === 0) return null;
    return { file: files[0], data: import_node_fs.default.readFileSync(import_node_path.default.join(dir, files[0]), "utf8") };
  } catch {
    return null;
  }
}
function serveStatic(req, res) {
  const url = new URL(req.url ?? "/", "http://localhost");
  let pathname = decodeURIComponent(url.pathname);
  if (pathname === "/") pathname = "/index.html";
  const target = import_node_path.default.resolve(args.dist, `.${pathname}`);
  if (!target.startsWith(args.dist)) {
    res.writeHead(403).end("Forbidden");
    return;
  }
  import_node_fs.default.stat(target, (err2, stat) => {
    if (err2 || !stat.isFile()) {
      if (pathname !== "/index.html") {
        serveStatic({ ...req, url: "/index.html" }, res);
        return;
      }
      res.writeHead(404, { "content-type": "text/plain; charset=utf-8" });
      res.end("\u672A\u627E\u5230\u9875\u9762\u3002\u8BF7\u5148\u6267\u884C npm run build\uFF0C\u6216\u7528 --dist \u6307\u5411\u6784\u5EFA\u76EE\u5F55\u3002");
      return;
    }
    const ext = import_node_path.default.extname(target).toLowerCase();
    res.writeHead(200, {
      "content-type": MIME[ext] ?? "application/octet-stream",
      "cache-control": ext === ".html" ? "no-cache" : "public, max-age=3600"
    });
    import_node_fs.default.createReadStream(target).pipe(res);
  });
}
var server = import_node_http.default.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname === "/api/health") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(
      JSON.stringify({
        ok: true,
        version: NET_VERSION,
        rooms: rooms.size,
        heroes: HEROES.map((h) => h.id),
        uptime: Math.round(process.uptime())
      })
    );
    return;
  }
  if (url.pathname === "/api/replays") {
    res.writeHead(200, { "content-type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ replays: listReplays() }));
    return;
  }
  const match = url.pathname.match(/^\/api\/replay\/([A-Z0-9]{5})$/);
  if (match) {
    const found = findReplay(match[1]);
    if (!found) {
      res.writeHead(404, { "content-type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "not-found" }));
      return;
    }
    res.writeHead(200, {
      "content-type": "application/json; charset=utf-8",
      ...url.searchParams.get("download") ? { "content-disposition": `attachment; filename="${found.file}"` } : {}
    });
    res.end(found.data);
    return;
  }
  serveStatic(req, res);
});
var rooms = /* @__PURE__ */ new Map();
var conns = /* @__PURE__ */ new Map();
function send(ws, msg) {
  if (ws.readyState === import_ws.WebSocket.OPEN) ws.send(JSON.stringify(msg));
}
function deliver(code, outs) {
  if (outs.length === 0) return;
  for (const [ws, conn] of conns) {
    if (conn.code !== code) continue;
    for (const out of outs) {
      const hit = out.to === "all" || (out.to === "spec" ? conn.seat === "spec" : conn.seat === out.to);
      if (hit) send(ws, out.msg);
    }
  }
}
function codeGen() {
  const alphabet = ROOM_CODE_ALPHABET;
  for (let attempt = 0; attempt < 50; attempt += 1) {
    let code = "";
    for (let i = 0; i < 5; i += 1) code += alphabet[import_node_crypto.default.randomInt(alphabet.length)];
    if (!rooms.has(code)) return code;
  }
  return import_node_crypto.default.randomUUID().slice(0, 5).toUpperCase();
}
function sendCurrent(ws, room, seat, now) {
  if (!room.state || room.phase === "lobby") return;
  const outs = room.startedOut(now);
  for (const out of outs) {
    const hit = out.to === "all" || (out.to === "spec" ? seat === "spec" : out.to === seat);
    if (hit) send(ws, out.msg);
  }
}
var wss = new import_ws.WebSocketServer({ noServer: true });
server.on("upgrade", (req, socket, head) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (url.pathname !== "/ws") {
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => wss.emit("connection", ws, req));
});
wss.on("connection", (ws) => {
  conns.set(ws, {
    code: "",
    seat: "spec",
    token: "",
    lastSeen: Date.now(),
    offline: false,
    windowStart: Date.now(),
    count: 0
  });
  send(ws, { t: "welcome", version: NET_VERSION, time: Date.now() });
  ws.on("message", (raw) => {
    const conn = conns.get(ws);
    if (!conn) return;
    const now = Date.now();
    conn.lastSeen = now;
    if (conn.offline) conn.offline = false;
    if (now - conn.windowStart > 1e3) {
      conn.windowStart = now;
      conn.count = 0;
    }
    conn.count += 1;
    if (conn.count > 40) {
      send(ws, { t: "error", code: "rate", message: "\u64CD\u4F5C\u592A\u9891\u7E41\uFF0C\u8BF7\u7A0D\u540E\u518D\u8BD5" });
      return;
    }
    let msg;
    try {
      msg = JSON.parse(String(raw));
    } catch {
      send(ws, { t: "error", code: "bad-request", message: "\u6D88\u606F\u683C\u5F0F\u9519\u8BEF" });
      return;
    }
    if (msg.t === "ping") {
      send(ws, { t: "pong", at: msg.at });
      return;
    }
    if (msg.t === "create") {
      if (msg.version !== NET_VERSION) {
        send(ws, {
          t: "error",
          code: "version",
          message: `\u7248\u672C\u4E0D\u4E00\u81F4\uFF08\u670D\u52A1\u5668 ${NET_VERSION}\uFF0C\u672C\u673A ${msg.version}\uFF09\u3002\u8BF7\u5237\u65B0\u9875\u9762\u6216\u4F7F\u7528\u540C\u4E00\u7248\u672C\u3002`
        });
        return;
      }
      const mode = msg.mode === "blackjack" ? "blackjack" : "duel";
      const code = codeGen();
      const room2 = new Room(code, mode, normalizeConfig(mode, msg.config), now);
      room2.onEnd = saveReplay;
      const token = import_node_crypto.default.randomUUID();
      const player = room2.addPlayer({
        token,
        name: sanitizeName(msg.name, "\u623F\u4E3B"),
        heroId: msg.heroId,
        deck: msg.deck ?? [],
        deckName: msg.deckName ?? "",
        now
      });
      if (!player) {
        send(ws, { t: "error", code: "busy", message: "\u521B\u5EFA\u623F\u95F4\u5931\u8D25" });
        return;
      }
      room2.hostSeat = player.seat;
      rooms.set(code, room2);
      conn.code = code;
      conn.seat = player.seat;
      conn.token = token;
      send(ws, { t: "seated", code, seat: player.seat, token, room: room2.snapshot() });
      console.log(`[room] ${code} ${mode} \u521B\u5EFA`);
      return;
    }
    if (msg.t === "join" || msg.t === "spectate") {
      if (msg.version !== NET_VERSION) {
        send(ws, {
          t: "error",
          code: "version",
          message: `\u7248\u672C\u4E0D\u4E00\u81F4\uFF08\u670D\u52A1\u5668 ${NET_VERSION}\uFF0C\u672C\u673A ${msg.version}\uFF09\u3002\u8BF7\u5237\u65B0\u9875\u9762\u6216\u4F7F\u7528\u540C\u4E00\u7248\u672C\u3002`
        });
        return;
      }
      const code = normalizeRoomCode(msg.code);
      if (!isValidRoomCode(code)) {
        send(ws, { t: "error", code: "not-found", message: "\u623F\u95F4\u7801\u683C\u5F0F\u4E0D\u6B63\u786E" });
        return;
      }
      const room2 = rooms.get(code);
      if (!room2) {
        send(ws, { t: "error", code: "not-found", message: "\u623F\u95F4\u4E0D\u5B58\u5728\u6216\u5DF2\u5173\u95ED" });
        return;
      }
      const wanted = "token" in msg ? msg.token : void 0;
      const existing = wanted ? room2.findPlayer(wanted) : void 0;
      if (existing) {
        conn.code = code;
        conn.seat = existing.seat;
        conn.token = existing.token;
        deliver(code, room2.markPlayerOnline(existing.seat, true, now));
        send(ws, {
          t: "seated",
          code,
          seat: existing.seat,
          token: existing.token,
          room: room2.snapshot()
        });
        sendCurrent(ws, room2, existing.seat, now);
        return;
      }
      const specExisting = wanted ? room2.findSpectator(wanted) : void 0;
      if (specExisting) {
        conn.code = code;
        conn.seat = "spec";
        conn.token = specExisting.token;
        deliver(code, room2.markSpectatorOnline(specExisting.token, true, now));
        send(ws, {
          t: "seated",
          code,
          seat: "spec",
          token: specExisting.token,
          room: room2.snapshot()
        });
        sendCurrent(ws, room2, "spec", now);
        return;
      }
      if (msg.t === "join" && room2.phase === "lobby") {
        const token2 = import_node_crypto.default.randomUUID();
        const player = room2.addPlayer({
          token: token2,
          name: sanitizeName(msg.name, "\u73A9\u5BB6"),
          heroId: msg.heroId ?? "",
          deck: msg.deck ?? [],
          deckName: msg.deckName ?? "",
          now
        });
        if (!player) {
          send(ws, { t: "error", code: "full", message: "\u623F\u95F4\u5DF2\u6EE1\uFF0C\u53EF\u4EE5\u6539\u4E3A\u89C2\u6218" });
          return;
        }
        conn.code = code;
        conn.seat = player.seat;
        conn.token = token2;
        deliver(code, room2.roomOut());
        send(ws, { t: "seated", code, seat: player.seat, token: token2, room: room2.snapshot() });
        return;
      }
      const token = import_node_crypto.default.randomUUID();
      const spec = room2.addSpectator(token, msg.t === "spectate" ? msg.name ?? "\u89C2\u4F17" : "\u89C2\u4F17", now);
      conn.code = code;
      conn.seat = "spec";
      conn.token = spec.token;
      deliver(code, room2.roomOut());
      send(ws, { t: "seated", code, seat: "spec", token: spec.token, room: room2.snapshot() });
      sendCurrent(ws, room2, "spec", now);
      return;
    }
    const room = conn.code ? rooms.get(conn.code) : void 0;
    if (!room) {
      send(ws, { t: "error", code: "not-found", message: "\u5C1A\u672A\u8FDB\u5165\u623F\u95F4" });
      return;
    }
    if (msg.t === "resync") {
      sendCurrent(ws, room, conn.seat, now);
      return;
    }
    if (msg.t === "leave") {
      if (conn.seat !== "spec") deliver(room.code, room.markPlayerOnline(conn.seat, false, now));
      send(ws, { t: "left", message: "\u5DF2\u79BB\u5F00\u623F\u95F4" });
      conn.code = "";
      conn.seat = "spec";
      conn.token = "";
      return;
    }
    if (conn.seat === "spec") {
      send(ws, { t: "error", code: "bad-request", message: "\u89C2\u6218\u6A21\u5F0F\u4E0D\u80FD\u64CD\u4F5C" });
      return;
    }
    const outs = room.handle(conn.seat, msg, now);
    deliver(room.code, outs);
  });
  ws.on("close", () => {
    const conn = conns.get(ws);
    conns.delete(ws);
    if (!conn?.code) return;
    const room = rooms.get(conn.code);
    if (!room) return;
    if (conn.seat === "spec") {
      deliver(conn.code, room.markSpectatorOnline(conn.token, false, Date.now()));
    } else {
      deliver(conn.code, room.markPlayerOnline(conn.seat, false, Date.now()));
    }
  });
  ws.on("error", () => {
  });
});
setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms) {
    deliver(code, room.tick(now));
    if (!roomHasOnline(room) && now - room.lastActivity > 10 * 6e4) {
      rooms.delete(code);
      console.log(`[room] ${code} \u56DE\u6536`);
    }
  }
  for (const [ws, conn] of conns) {
    if (!conn.offline && now - conn.lastSeen > 45e3) {
      conn.offline = true;
      const room = rooms.get(conn.code);
      if (room) {
        if (conn.seat === "spec") deliver(conn.code, room.markSpectatorOnline(conn.token, false, now));
        else deliver(conn.code, room.markPlayerOnline(conn.seat, false, now));
      }
    }
    if (now - conn.lastSeen > 12e4) {
      ws.terminate();
    }
  }
}, 5e3).unref?.();
server.listen(args.port, args.host, () => {
  console.log("");
  console.log("  \u821E\u53F0\u4EA4\u7EC7 \xB7 \u8054\u673A\u4E2D\u7EE7");
  console.log(`  \u7248\u672C    ${NET_VERSION}`);
  console.log(`  \u5730\u5740    http://localhost:${args.port}`);
  console.log(`  \u9759\u6001    ${args.dist}`);
  console.log(`  \u6218\u62A5    ${args.replays}`);
  console.log("");
  console.log(`  \u516C\u7F51\u5171\u4EAB\uFF1Acloudflared tunnel --url http://localhost:${args.port}`);
  console.log("");
});
