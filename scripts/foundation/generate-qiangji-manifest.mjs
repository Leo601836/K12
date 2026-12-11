import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();
const manifestPath = path.join(root, "data", "foundation", "manifests", "qiangji.official.jsonl");
const reportPath = path.join(root, "reports", "foundation", "qiangji-acquisition.md");
const annualCoveragePath = path.join(root, "data", "foundation", "mappings", "qiangji-annual-source-coverage.jsonl");
const officialPageFactsPath = path.join(root, "data", "foundation", "mappings", "qiangji-2020-2021-official-page-facts.jsonl");
const rawRoot = path.join(root, "data", "foundation", "raw", "qiangji");
const existingManifestRecords = readExistingManifest(manifestPath);
const verifiedAt = "2026-07-22";
const retrievedAt = "2026-07-22T19:00:00+08:00";
const years = Array.from({ length: 15 }, (_, index) => 2012 + index);

const institutions = [
  { code: "10001", name: "北京大学", archive: "https://bkzs.pku.edu.cn/zslb/qjjh/index.htm", current: "https://bkzs.pku.edu.cn/tzgg/4dc8487f304e476786627574e8744c27.htm", arrangements: true, standards: true },
  { code: "10002", name: "中国人民大学", archive: "https://gaokao.chsi.com.cn/gkzt/jcxkzs", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260408/2293461662.html", arrangements: false, standards: true },
  { code: "10003", name: "清华大学", archive: "https://m.admissions.tsinghua.edu.cn/gnxs/qjjh.htm", current: "https://www.admissions.tsinghua.edu.cn/info/1033/2166.htm", arrangements: true, standards: true },
  { code: "10006", name: "北京航空航天大学", archive: "https://zs.buaa.edu.cn/tslx/qjjh.htm", current: "https://zs.buaa.edu.cn/info/1008/3538.htm", arrangements: true, standards: true },
  { code: "10007", name: "北京理工大学", archive: "https://gaokao.chsi.com.cn/gkzt/jcxkzs", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260413/2293468163.html", arrangements: false, standards: true },
  { code: "10019", name: "中国农业大学", archive: "https://jwzs.cau.edu.cn/col/col42844/index.html", current: "https://jwzs.cau.edu.cn/art/2026/4/7/art_42844_1106445.html", arrangements: true, standards: true },
  { code: "10027", name: "北京师范大学", archive: "https://admission.bnu.edu.cn/tslx/qjjh/index.html", current: "https://admission.bnu.edu.cn/tslx/qjjh/92f152d9b1594ff082b72498f95f2588.html", arrangements: true, standards: true },
  { code: "10052", name: "中央民族大学", archive: "https://zb.muc.edu.cn/content/zs/a4b1e777-f0de-11ee-a4af-00163e36a0b0.htm", current: "https://zb.muc.edu.cn/content/zs/qjjh/a35f4050-33b1-11f1-98a5-6c92bf4353bb.htm", arrangements: false, standards: true },
  { code: "10055", name: "南开大学", archive: "https://zsb.nankai.edu.cn/Baokao/index.html", current: "https://zsb.nankai.edu.cn/2026-04-07/1792", arrangements: true, standards: true },
  { code: "10056", name: "天津大学", archive: "https://zs.tju.edu.cn/ym21/bkzn/ztzs/qjjh.htm", current: "https://zs.tju.edu.cn/info/1116/3829.htm", arrangements: true, standards: true },
  { code: "10141", name: "大连理工大学", archive: "https://zs.dlut.edu.cn/recruitmentGuide?recruitmentGuideType=2", current: "https://zs.dlut.edu.cn/recruitmentGuide?recruitmentGuideType=2", arrangements: true, standards: true },
  { code: "10145", name: "东北大学", archive: "https://zs.neu.edu.cn/p11353c11185/listm.htm", current: "https://zs.neu.edu.cn/2026/0405/c11353a452042/pagem.htm", arrangements: false, standards: true },
  { code: "10183", name: "吉林大学", archive: "https://zsb.jlu.edu.cn/list/7.html", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260414/2293468130.html", arrangements: true, standards: true },
  { code: "10213", name: "哈尔滨工业大学", archive: "https://zsb.hit.edu.cn/article/category/93be5a9c1ba94233f727f81d8d610912", current: "https://zsb.hit.edu.cn/article/read/806b100342463d3a642abddb81fef880", arrangements: true, standards: true },
  { code: "10246", name: "复旦大学", archive: "https://ao.fudan.edu.cn/qjjh/list.htm", current: "https://ao.fudan.edu.cn/d5/02/c40768a775426/page.htm", arrangements: true, standards: true },
  { code: "10247", name: "同济大学", archive: "https://xxgk.tongji.edu.cn/index.php?classid=3141", current: "https://xxgk.tongji.edu.cn/index.php?classid=3141&newsid=21180&t=show", arrangements: true, standards: true },
  { code: "10248", name: "上海交通大学", archive: "https://gk.sjtu.edu.cn/phone/list/zszcjtslxzsbf", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260414/2293461887.html", arrangements: true, standards: true },
  { code: "10269", name: "华东师范大学", archive: "https://xxgk.ecnu.edu.cn/qjjhjz/list.htm", current: "https://zsb.ecnu.edu.cn/7d/fb/c37584a753147/page.htm", arrangements: true, standards: true },
  { code: "10284", name: "南京大学", archive: "https://gaokao.chsi.com.cn/gkzt/jcxkzs", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260410/2293459687.html", arrangements: true, standards: true },
  { code: "10286", name: "东南大学", archive: "https://zsb.seu.edu.cn/qjjh/listm.htm", current: "https://zsb.seu.edu.cn/2026/0407/c23610a561016/page.htm", arrangements: true, standards: true },
  { code: "10335", name: "浙江大学", archive: "https://zdzsc.zju.edu.cn/qjjh2/list.htm", current: "https://zdzsc.zju.edu.cn/2026/0412/c87333a3150289/page.htm", arrangements: true, standards: true },
  { code: "10358", name: "中国科学技术大学", archive: "https://zsb.ustc.edu.cn/qjjh/list.htm", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260410/2293459760.html", arrangements: true, standards: true },
  { code: "10384", name: "厦门大学", archive: "https://zs.xmu.edu.cn/bks/tslzs/qjjh.htm", current: "https://zs.xmu.edu.cn/info/1172/35792.htm", arrangements: true, standards: true },
  { code: "10422", name: "山东大学", archive: "https://www.bkzs.sdu.edu.cn/tslxzs/qjjh.htm", current: "https://www.bkzs.sdu.edu.cn/info/1028/2583.htm", arrangements: true, standards: true },
  { code: "10423", name: "中国海洋大学", archive: "https://bkzs.ouc.edu.cn/17836/list.htm", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260409/2293461685.html", arrangements: true, standards: true },
  { code: "10486", name: "武汉大学", archive: "https://aoff.whu.edu.cn/zsxx1/zsz/11.htm", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260409/2293461694.html", arrangements: true, standards: true },
  { code: "10487", name: "华中科技大学", archive: "https://zsb.hust.edu.cn/bkzn/qjjh.htm", current: "https://zsb.hust.edu.cn/info/1006/3040.htm", arrangements: true, standards: true },
  { code: "10532", name: "湖南大学", archive: "https://admi.hnu.edu.cn/zsxxw/zszc/zsjz.htm", current: "https://admi.hnu.edu.cn/info/1186/7295.htm", arrangements: true, standards: true },
  { code: "10533", name: "中南大学", archive: "https://zhaosheng.csu.edu.cn/tslxzs/qjjh.htm", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260409/2293461682.html", arrangements: true, standards: true },
  { code: "91002", name: "国防科技大学", archive: "https://www.nudt.edu.cn/bkzs/xxgk/zsjz/index.htm", current: "https://www.nudt.edu.cn/bkzs/xxgk/tzgg/c1924d44081f40d6ac14bb4ff80b2c02.htm", arrangements: true, standards: true },
  { code: "10558", name: "中山大学", archive: "https://gaokao.chsi.com.cn/gkzt/jcxkzs", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260410/2293461769.html", arrangements: true, standards: true },
  { code: "10561", name: "华南理工大学", archive: "https://gaokao.chsi.com.cn/gkzt/jcxkzs", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260407/2293459569.html", arrangements: true, standards: true },
  { code: "10610", name: "四川大学", archive: "https://gaokao.chsi.com.cn/gkzt/jcxkzs", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260411/2293468126.html", arrangements: true, standards: true },
  { code: "10614", name: "电子科技大学", archive: "https://zs.uestc.edu.cn/category/2.html", current: "https://zs.uestc.edu.cn/view/2098.html", arrangements: true, standards: true },
  { code: "10611", name: "重庆大学", archive: "https://zhaosheng.cqu.edu.cn/", current: "https://zhaosheng.cqu.edu.cn/pub/desktopend/contentpage/1181", arrangements: true, standards: true },
  { code: "10698", name: "西安交通大学", archive: "https://gaokao.chsi.com.cn/gkzt/jcxkzs", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260410/2293459769.html", arrangements: true, standards: true },
  { code: "10699", name: "西北工业大学", archive: "https://zsb.nwpu.edu.cn/", current: "https://gaokao.chsi.com.cn/gkxx/qjjh/202604/20260409/2293461739.html", arrangements: true, standards: true },
  { code: "10712", name: "西北农林科技大学", archive: "https://zhshw.nwafu.edu.cn/zsjzZ/qjjhZ/index.htm", current: "https://zhshw.nwsuaf.edu.cn/zszn/zszc/db0b9600ccb146b0bb5c61f1074632a7.htm", arrangements: true, standards: true },
  { code: "10730", name: "兰州大学", archive: "https://zsb.lzu.edu.cn/qiangjijihua/index.html", current: "https://zsb.lzu.edu.cn/zhaoshengdongtai/tongzhigonggao/2026/0409/330046.html", arrangements: true, standards: true },
];

const annualBrochureSources = {"2022":{"10001":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220407/2178946901.html","publisher":"阳光高考","publishedAt":"2022-04-07"},"10002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178567469.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10003":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220402/2178064493.html","publisher":"阳光高考","publishedAt":"2022-04-02"},"10006":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220408/2179692008.html","publisher":"阳光高考","publishedAt":"2022-04-08"},"10007":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220328/2175918079.html","publisher":"阳光高考","publishedAt":"2022-03-28"},"10019":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220331/2177170380.html","publisher":"阳光高考","publishedAt":"2022-03-31"},"10027":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178425953.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10052":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220402/2178064484.html","publisher":"阳光高考","publishedAt":"2022-04-02"},"10055":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220401/2177872404.html","publisher":"阳光高考","publishedAt":"2022-04-01"},"10056":{"url":"https://zs.tju.edu.cn/info/1116/1891.htm","publisher":"天津大学","publishedAt":null},"10141":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220331/2177206606.html","publisher":"阳光高考","publishedAt":"2022-03-31"},"10145":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220329/2176496612.html","publisher":"阳光高考","publishedAt":"2022-03-29"},"10183":{"url":"https://zsb.jlu.edu.cn/info/2659.html","publisher":"吉林大学","publishedAt":"2022-04-02"},"10213":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220402/2177936073.html","publisher":"阳光高考","publishedAt":"2022-04-02"},"10246":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178424831.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10247":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178377757.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10248":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178425941.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10269":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220407/2178568205.html","publisher":"阳光高考","publishedAt":"2022-04-07"},"10284":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220408/2179994794.html","publisher":"阳光高考","publishedAt":"2022-04-08"},"10286":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220331/2177183884.html","publisher":"阳光高考","publishedAt":"2022-03-31"},"10335":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178416231.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10358":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220402/2178236357.html","publisher":"阳光高考","publishedAt":"2022-04-02"},"10384":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220331/2177204565.html","publisher":"阳光高考","publishedAt":"2022-03-31"},"10422":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220329/2176565658.html","publisher":"阳光高考","publishedAt":"2022-03-29"},"10423":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220324/2175051733.html","publisher":"阳光高考","publishedAt":"2022-03-24"},"10486":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220330/2176753068.html","publisher":"阳光高考","publishedAt":"2022-03-30"},"10487":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178377729.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10532":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220324/2175051870.html","publisher":"阳光高考","publishedAt":"2022-03-24"},"10533":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178377736.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10558":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220331/2177107249.html","publisher":"阳光高考","publishedAt":"2022-03-31"},"10561":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220324/2175051773.html","publisher":"阳光高考","publishedAt":"2022-03-24"},"10610":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220402/2178030104.html","publisher":"阳光高考","publishedAt":"2022-04-02"},"10611":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220328/2175962058.html","publisher":"阳光高考","publishedAt":"2022-03-28"},"10614":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220402/2178064505.html","publisher":"阳光高考","publishedAt":"2022-04-02"},"10698":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220406/2178377745.html","publisher":"阳光高考","publishedAt":"2022-04-06"},"10699":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220329/2176582501.html","publisher":"阳光高考","publishedAt":"2022-03-29"},"10712":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220328/2175915037.html","publisher":"阳光高考","publishedAt":"2022-03-28"},"10730":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202203/20220325/2175422802.html","publisher":"阳光高考","publishedAt":"2022-03-25"},"91002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202204/20220402/2177935936.html","publisher":"阳光高考","publishedAt":"2022-04-02"}},"2023":{"10001":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230420/2278285977.html","publisher":"阳光高考","publishedAt":"2023-04-20"},"10002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230409/2273561211.html","publisher":"阳光高考","publishedAt":"2023-04-09"},"10003":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230420/2278285975.html","publisher":"阳光高考","publishedAt":"2023-04-20"},"10006":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230407/2272710301.html","publisher":"阳光高考","publishedAt":"2023-04-07"},"10007":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230407/2272705237.html","publisher":"阳光高考","publishedAt":"2023-04-07"},"10019":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273588699.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10027":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230411/2274600683.html","publisher":"阳光高考","publishedAt":"2023-04-11"},"10052":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230409/2273573399.html","publisher":"阳光高考","publishedAt":"2023-04-09"},"10055":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273588633.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10056":{"url":"https://zs.tju.edu.cn/info/1116/2132.htm","publisher":"天津大学","publishedAt":"2023-04-09"},"10141":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230419/2277668895.html","publisher":"阳光高考","publishedAt":"2023-04-19"},"10145":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230418/2277110516.html","publisher":"阳光高考","publishedAt":"2023-04-18"},"10183":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230409/2273573416.html","publisher":"阳光高考","publishedAt":"2023-04-09"},"10213":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230419/2277629173.html","publisher":"阳光高考","publishedAt":"2023-04-19"},"10246":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230414/2276049105.html","publisher":"阳光高考","publishedAt":"2023-04-14"},"10247":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273876614.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10248":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230414/2276450816.html","publisher":"阳光高考","publishedAt":"2023-04-14"},"10269":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230411/2275003777.html","publisher":"阳光高考","publishedAt":"2023-04-11"},"10284":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230417/2276544749.html","publisher":"阳光高考","publishedAt":"2023-04-17"},"10286":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230412/2275363663.html","publisher":"阳光高考","publishedAt":"2023-04-12"},"10335":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273873019.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10358":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230411/2274669392.html","publisher":"阳光高考","publishedAt":"2023-04-11"},"10384":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273573439.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10422":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273786772.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10423":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273873008.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10486":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230408/2273248856.html","publisher":"阳光高考","publishedAt":"2023-04-08"},"10487":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230408/2273248852.html","publisher":"阳光高考","publishedAt":"2023-04-08"},"10532":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230408/2273248807.html","publisher":"阳光高考","publishedAt":"2023-04-08"},"10533":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230409/2273573402.html","publisher":"阳光高考","publishedAt":"2023-04-09"},"10558":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230409/2273573425.html","publisher":"阳光高考","publishedAt":"2023-04-09"},"10561":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230408/2273248813.html","publisher":"阳光高考","publishedAt":"2023-04-08"},"10610":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2273874500.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10611":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230408/2273248780.html","publisher":"阳光高考","publishedAt":"2023-04-08"},"10614":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230411/2274779558.html","publisher":"阳光高考","publishedAt":"2023-04-11"},"10698":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230410/2274246956.html","publisher":"阳光高考","publishedAt":"2023-04-10"},"10699":{"url":"https://xxgk.nwpu.edu.cn/__local/9/F5/CF/AFD2D86D9F88291CCDDB5009A91_1BB61AEC_4E610.pdf","publisher":"西北工业大学","publishedAt":"2023-04-08"},"10712":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230414/2276049102.html","publisher":"阳光高考","publishedAt":"2023-04-14"},"10730":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230419/2277956969.html","publisher":"阳光高考","publishedAt":"2023-04-19"},"91002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202304/20230409/2273573404.html","publisher":"阳光高考","publishedAt":"2023-04-09"}},"2024":{"10001":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293288029.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293286089.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10003":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293288034.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10006":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293289642.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10007":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288060.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10019":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293281220.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10027":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288095.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10052":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293287775.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10055":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240409/2293280925.html","publisher":"阳光高考","publishedAt":"2024-04-09"},"10056":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240409/2293280943.html","publisher":"阳光高考","publishedAt":"2024-04-09"},"10141":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293281402.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10145":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293281410.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10183":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293281394.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10213":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293290436.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10246":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293287752.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10247":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293289528.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10248":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293287934.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10269":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288056.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10284":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288061.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10286":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288048.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10335":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240415/2293288170.html","publisher":"阳光高考","publishedAt":"2024-04-15"},"10358":{"url":"https://www.sdzk.cn/NewsInfo.aspx?NewsID=6481","publisher":"山东省教育招生考试院","publishedAt":"2024-04-12"},"10384":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293281448.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10422":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293287486.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10423":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288045.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10486":{"url":"https://aoff.whu.edu.cn/info/1067/5576.htm","publisher":"武汉大学","publishedAt":"2024-04-10"},"10487":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293289649.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10532":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293289495.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10533":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288065.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10558":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293289513.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10561":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240409/2293281103.html","publisher":"阳光高考","publishedAt":"2024-04-09"},"10610":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293289524.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10611":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293281384.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10614":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293286076.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10698":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288104.html","publisher":"阳光高考","publishedAt":"2024-04-12"},"10699":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240410/2293286070.html","publisher":"阳光高考","publishedAt":"2024-04-10"},"10712":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240411/2293287822.html","publisher":"阳光高考","publishedAt":"2024-04-11"},"10730":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240407/2293285632.html","publisher":"阳光高考","publishedAt":"2024-04-07"},"91002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202404/20240412/2293288099.html","publisher":"阳光高考","publishedAt":"2024-04-12"}},"2025":{"10001":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250423/2293378252.html","publisher":"阳光高考","publishedAt":"2025-04-23"},"10002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374475.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10003":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250423/2293378246.html","publisher":"阳光高考","publishedAt":"2025-04-23"},"10006":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250416/2293374026.html","publisher":"阳光高考","publishedAt":"2025-04-16"},"10007":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250416/2293374042.html","publisher":"阳光高考","publishedAt":"2025-04-16"},"10019":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250416/2293374041.html","publisher":"阳光高考","publishedAt":"2025-04-16"},"10027":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293374484.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10052":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250421/2293378084.html","publisher":"阳光高考","publishedAt":"2025-04-21"},"10055":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250419/2293376972.html","publisher":"阳光高考","publishedAt":"2025-04-19"},"10056":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374470.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10141":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250416/2293374029.html","publisher":"阳光高考","publishedAt":"2025-04-16"},"10145":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374079.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10183":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250424/2293379491.html","publisher":"阳光高考","publishedAt":"2025-04-24"},"10213":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250421/2293378095.html","publisher":"阳光高考","publishedAt":"2025-04-21"},"10246":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250421/2293377009.html","publisher":"阳光高考","publishedAt":"2025-04-21"},"10247":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250422/2293377060.html","publisher":"阳光高考","publishedAt":"2025-04-22"},"10248":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250422/2293377051.html","publisher":"阳光高考","publishedAt":"2025-04-22"},"10269":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374078.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10284":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250422/2293377058.html","publisher":"阳光高考","publishedAt":"2025-04-22"},"10286":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293376963.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10335":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250422/2293377050.html","publisher":"阳光高考","publishedAt":"2025-04-22"},"10358":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250422/2293377041.html","publisher":"阳光高考","publishedAt":"2025-04-22"},"10384":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293376965.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10422":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293374477.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10423":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374466.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10486":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374081.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10487":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374473.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10532":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293373233.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10533":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293374480.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10558":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293376933.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10561":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374067.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"10610":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293374479.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10611":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293374481.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10614":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293373231.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10698":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250421/2293377002.html","publisher":"阳光高考","publishedAt":"2025-04-21"},"10699":{"url":"https://zsb.nwpu.edu.cn/f/newsCenter/article/c7cc4f3f09ae4fb391b575597b9a5661","publisher":"西北工业大学","publishedAt":null},"10712":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250418/2293373234.html","publisher":"阳光高考","publishedAt":"2025-04-18"},"10730":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250417/2293374467.html","publisher":"阳光高考","publishedAt":"2025-04-17"},"91002":{"url":"https://gaokao.chsi.com.cn/gkxx/qjjh/202504/20250419/2293376969.html","publisher":"阳光高考","publishedAt":"2025-04-19"}}};

// 强基计划始于 2020 年。2020/2021 年仅首批 36 校适用；东北大学、湖南大学、
// 西北农林科技大学自 2022 年加入。sourceScope 用来防止把“官方索引页/新闻摘要”
// 误标成已经取得完整招生简章。
const historicalLaunchSources = {
  2020: {
    "10001": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905288998.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10002": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/?start=330", publisher: "阳光高考", publishedAt: "2020-05-07", sourceScope: "official_index", evidence: "官方强基栏目索引可见该年度招生简章标题，独立详情 URL 尚未定位" },
    "10003": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905326040.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10006": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905288994.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10007": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905289045.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10019": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905290043.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10027": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200512/1909202138.html", publisher: "阳光高考", publishedAt: "2020-05-12" },
    "10052": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200508/1906109420.html", publisher: "阳光高考", publishedAt: "2020-05-08" },
    "10055": { url: "https://news.nankai.edu.cn/ywsd/system/2020/05/07/030039095.shtml", publisher: "南开大学", publishedAt: "2020-05-07", sourceScope: "official_summary", evidence: "南开大学新闻网官方招生简章摘要，含专业、报名条件和培养模式；未冒充完整简章" },
    "10056": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905088679.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10141": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905282154.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10183": { url: "https://jlu.edu.cn/info/1111/47679.htm", publisher: "吉林大学", publishedAt: "2020-05-08" },
    "10213": { url: "https://zsb.hit.edu.cn/article/read/78492bad3a25b0e80fb6cf8c46524739", publisher: "哈尔滨工业大学", publishedAt: "2020-05-08" },
    "10246": { url: "https://ao.fudan.edu.cn/a7/a2/c36330a436130/page.htm", publisher: "复旦大学", publishedAt: "2020-05-07" },
    "10247": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200509/1907000324.html", publisher: "阳光高考", publishedAt: "2020-05-09" },
    "10248": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905295937.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10269": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905300350.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10284": { url: "https://www.nju.edu.cn/info/3191/206081.htm", publisher: "南京大学", publishedAt: "2020-05-07", sourceScope: "official_summary", evidence: "南京大学官网官方招生简章报道，含专业、入围、校测、公式和培养要点；未冒充完整简章" },
    "10286": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905295942.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10335": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905300335.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10358": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905300343.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10384": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905240868.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10422": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200506/1903979285.html", publisher: "阳光高考", publishedAt: "2020-05-06" },
    "10423": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905087160.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10486": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200506/1903976174.html", publisher: "阳光高考", publishedAt: "2020-05-06" },
    "10487": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905257580.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10533": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905319183.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "91002": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905300347.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10558": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905240840.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10561": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905030116.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10610": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200509/1907000337.html", publisher: "阳光高考", publishedAt: "2020-05-09" },
    "10614": { url: "https://xxgkw.uestc.edu.cn/__local/5/3F/7F/1E0EE92AA23E61E2FC958B26062_337C50A9_9D738.pdf", publisher: "电子科技大学", publishedAt: "2020-05-08" },
    "10611": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200509/1907000317.html", publisher: "阳光高考", publishedAt: "2020-05-09" },
    "10698": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200507/1905088587.html", publisher: "阳光高考", publishedAt: "2020-05-07" },
    "10699": { url: "https://news.nwpu.edu.cn/info/1002/70008.htm", publisher: "西北工业大学", publishedAt: "2020-05-09" },
    "10730": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202005/20200506/1904016040.html", publisher: "阳光高考", publishedAt: "2020-05-06" }
  },
  2021: {
    "10001": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210412/2057170145.html", publisher: "阳光高考", publishedAt: "2021-04-12" },
    "10002": { url: "https://rdzs.ruc.edu.cn/cms/view/ztlm/2084/", publisher: "中国人民大学", publishedAt: "2021-04-07", sourceScope: "official_index", evidence: "校方招生平台确认强基计划栏目，但历史独立详情 URL 尚未定位" },
    "10003": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210412/2057274670.html", publisher: "阳光高考", publishedAt: "2021-04-12" },
    "10006": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210406/2054751901.html", publisher: "阳光高考", publishedAt: "2021-04-06" },
    "10007": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202103/20210330/2050123318.html", publisher: "阳光高考", publishedAt: "2021-03-30" },
    "10019": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210407/2055458756.html", publisher: "阳光高考", publishedAt: "2021-04-07" },
    "10027": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210407/2055857377.html", publisher: "阳光高考", publishedAt: "2021-04-07" },
    "10052": { url: "https://zb.muc.edu.cn/content/zs/a4b1e777-f0de-11ee-a4af-00163e36a0b0.htm", publisher: "中央民族大学", publishedAt: "2021-04-08", sourceScope: "official_index", evidence: "校方强基计划专栏可核验项目连续性；旧版详情 URL 尚未定位" },
    "10055": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210406/2055196880.html", publisher: "阳光高考", publishedAt: "2021-04-06" },
    "10056": { url: "https://zs.tju.edu.cn/info/1151/1475.htm", publisher: "天津大学", publishedAt: "2021-04-01" },
    "10141": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202103/20210331/2051602683.html", publisher: "阳光高考", publishedAt: "2021-03-31" },
    "10183": { url: "https://zsb.jlu.edu.cn/index/articlelist/c_id/6/m/Classic/p/4.html", publisher: "吉林大学", publishedAt: "2021-04-07", sourceScope: "official_index", evidence: "校方特殊类型招生索引明确列出2021年4月7日招生简章，独立详情 URL 尚未定位" },
    "10213": { url: "https://zsb.hit.edu.cn/article/read/f705e180aa08e53114393193136564f4", publisher: "哈尔滨工业大学", publishedAt: "2021-04-02" },
    "10246": { url: "https://ao.fudan.edu.cn/a7/b2/c36330a436146/page.htm", publisher: "复旦大学", publishedAt: "2021-04-12" },
    "10247": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210412/2056568044.html", publisher: "阳光高考", publishedAt: "2021-04-12" },
    "10248": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210413/2057450356.html", publisher: "阳光高考", publishedAt: "2021-04-13" },
    "10269": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210406/2054164753.html", publisher: "阳光高考", publishedAt: "2021-04-06" },
    "10284": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210407/2055460273.html", publisher: "阳光高考", publishedAt: "2021-04-07" },
    "10286": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210402/2052902485.html", publisher: "阳光高考", publishedAt: "2021-04-02" },
    "10335": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210406/2054751961.html", publisher: "阳光高考", publishedAt: "2021-04-06" },
    "10358": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210406/2054025838.html", publisher: "阳光高考", publishedAt: "2021-04-06" },
    "10384": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210402/2052782718.html", publisher: "阳光高考", publishedAt: "2021-04-02" },
    "10422": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210402/2053483316.html", publisher: "阳光高考", publishedAt: "2021-04-02" },
    "10423": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210407/2055459986.html", publisher: "阳光高考", publishedAt: "2021-04-07" },
    "10486": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202103/20210331/2051395084.html", publisher: "阳光高考", publishedAt: "2021-03-31" },
    "10487": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210408/2055894391.html", publisher: "阳光高考", publishedAt: "2021-04-08" },
    "10533": { url: "https://zhaosheng.csu.edu.cn/info/1242/2120.htm", publisher: "中南大学", publishedAt: "2021-04-06" },
    "91002": { url: "https://www.nudt.edu.cn/tzgg/index2.htm", publisher: "国防科技大学", publishedAt: "2021-04-02", sourceScope: "official_index", evidence: "国防科技大学官方通知索引明确列出2021年强基计划招生简章，独立详情 URL 尚未定位" },
    "10558": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210407/2055460265.html", publisher: "阳光高考", publishedAt: "2021-04-07" },
    "10561": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210406/2054163849.html", publisher: "阳光高考", publishedAt: "2021-04-06" },
    "10610": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210409/2056345748.html", publisher: "阳光高考", publishedAt: "2021-04-09" },
    "10614": { url: "https://xxgkw.uestc.edu.cn/__local/4/81/00/360145C0AA9271DF8BDF1D38AC0_B71DC2E2_BC202.pdf", publisher: "电子科技大学", publishedAt: "2021-04-07" },
    "10611": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202103/20210331/2051635715.html", publisher: "阳光高考", publishedAt: "2021-03-31" },
    "10698": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202103/20210331/2050837410.html", publisher: "阳光高考", publishedAt: "2021-03-31" },
    "10699": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210408/2056202760.html", publisher: "阳光高考", publishedAt: "2021-04-08" },
    "10730": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202104/20210401/2051715253.html", publisher: "阳光高考", publishedAt: "2021-04-01" }
  }
};

annualBrochureSources[2020] = historicalLaunchSources[2020];
annualBrochureSources[2021] = historicalLaunchSources[2021];

const pilotStartYearByCode = new Map([
  ["10145", 2022],
  ["10532", 2022],
  ["10712", 2022],
]);

const pilotCohortPolicySource = "https://gaokao.chsi.com.cn/gkxx/qjjh/202403/20240301/2293259678-4.html";
const qiangjiLaunchPolicySource = "https://www.moe.gov.cn/srcsite/A15/moe_776/s3258/202001/t20200115_415589.html";

const officialPageFactGroups = [
  {
    institution_code: "10007",
    institution_name: "北京理工大学",
    year: 2020,
    metric: "minimum_composite_admission_score",
    subject_scope: "institution_published_minimum",
    source_url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202008/20200806/1955053268.html",
    values: [
      ["BJ", 640.35], ["TJ", 668.85], ["HE", 670.25], ["SX", 643.6], ["LN", 648.25],
      ["JL", 645], ["HL", 650.8], ["SH", 625.45], ["JS", 634.71], ["AH", 658.1],
      ["FJ", 648.05], ["JX", 650.45], ["SD", 649.85], ["HA", 672.9], ["HB", 638.2],
      ["GD", 638.5], ["GX", 642.35], ["CQ", 647.75], ["SC", 656.85], ["GZ", 647.45],
      ["YN", 644.31], ["SN", 661.7], ["XJ", 638.8],
    ],
  },
  {
    institution_code: "10019",
    institution_name: "中国农业大学",
    year: 2020,
    metric: "minimum_composite_admission_score",
    subject_scope: "institution_published_minimum",
    source_url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202008/20200806/1955093411.html",
    values: [["BJ", 630.87], ["TJ", 646.01], ["HE", 655.64], ["ZJ", 639.37], ["SD", 649.7], ["HA", 638.68]],
  },
  {
    institution_code: "10183",
    institution_name: "吉林大学",
    year: 2021,
    metric: "minimum_gaokao_shortlist_score",
    source_url: "https://zsb.jlu.edu.cn/info/2565.html",
    values: [
      ["BJ", "数学与应用数学", 574], ["BJ", "化学", 573],
      ["HE", "数学与应用数学", 617], ["HE", "物理学", 613], ["HE", "古文字学", 604],
      ["LN", "数学与应用数学", 615], ["LN", "物理学", 612], ["LN", "化学", 605], ["LN", "古文字学", 626],
      ["JL", "数学与应用数学", 595], ["JL", "物理学", 595], ["JL", "化学", 606], ["JL", "古文字学", 569],
      ["HL", "数学与应用数学", 583], ["HL", "化学", 588], ["HL", "古文字学", 605],
      ["SD", "数学与应用数学", 584], ["SD", "物理学", 588], ["SD", "化学", 609], ["SD", "古文字学", 580],
      ["HA", "数学与应用数学", 628], ["HA", "物理学", 634], ["HA", "古文字学", 616],
      ["AH", "数学与应用数学", 598], ["AH", "物理学", 600], ["AH", "化学", 603], ["AH", "古文字学", 613],
      ["HN", "数学与应用数学", 602], ["HN", "物理学", 586], ["HN", "化学", 590],
      ["ZJ", "化学", 651], ["HB", "化学", 596],
    ],
  },
  {
    institution_code: "91002",
    institution_name: "国防科技大学",
    year: 2021,
    metric: "minimum_composite_admission_score",
    subject_scope: "institution_published_minimum",
    source_url: "https://www.nudt.edu.cn/tzgg/5833f8f7d999499783e5d5177c491b30.htm",
    values: [["HN", 648.33], ["HA", 686.46], ["LN", 654.94], ["JX", 670.08], ["GZ", 621.14], ["SD", 657.44], ["SC", 681.69]],
  },
];

const officialStandardPageSources = {
  "10007:2020": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202008/20200806/1955053268.html", publisher: "阳光高考", publishedAt: "2020-08-06" },
  "10019:2020": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202008/20200806/1955093411.html", publisher: "阳光高考", publishedAt: "2020-08-06" },
  "10183:2020": { url: "https://zsb.jlu.edu.cn/info/2355.html", publisher: "吉林大学", publishedAt: "2020-07-27" },
  "10183:2021": { url: "https://zsb.jlu.edu.cn/info/2565.html", publisher: "吉林大学", publishedAt: "2021-06-26" },
  "10213:2021": { url: "https://zsb.hit.edu.cn/article/read/802357a7dca56f5536f4a2f235ea3d9e", publisher: "哈尔滨工业大学", publishedAt: "2021-06-26" },
  "10422:2021": { url: "https://www.bkzs.sdu.edu.cn/info/1026/1920.htm", publisher: "山东大学", publishedAt: "2021-07-04" },
  "10423:2020": { url: "https://gaokao.chsi.com.cn/gkxx/qjjh/202008/20200806/1955013818.html", publisher: "阳光高考", publishedAt: "2020-08-06" },
  "10730:2020": { url: "https://zsb.lzu.edu.cn/zsbnew/upload/files/20200727/1abc4c6b99eb4356b7fcc3334534e538.pdf", publisher: "兰州大学", publishedAt: "2020-07-27" },
  "91002:2021": { url: "https://www.nudt.edu.cn/tzgg/5833f8f7d999499783e5d5177c491b30.htm", publisher: "国防科技大学", publishedAt: "2021-07-03" },
  "10019:2026": { url: "https://jwzs.cau.edu.cn/art/2026/7/4/art_42844_1121267.html", publisher: "中国农业大学", publishedAt: "2026-07-04" },
  "10056:2023": { url: "https://zs.tju.edu.cn/info/1116/2261.htm", publisher: "天津大学", publishedAt: null },
  "10213:2026": { url: "https://zsb.hit.edu.cn/article/read/b73613f7523a166c5067467eaa125d50", publisher: "哈尔滨工业大学", publishedAt: null },
  "10247:2025": { url: "https://xxgk.tongji.edu.cn/index.php?classid=3141&newsid=19971&t=show", publisher: "同济大学", publishedAt: null },
  "10384:2022": { url: "https://zs.xmu.edu.cn/info/1172/4824.htm", publisher: "厦门大学", publishedAt: null },
  "10384:2024": { url: "https://zs.xmu.edu.cn/info/1050/30291.htm", publisher: "厦门大学", publishedAt: null },
  "10532:2022": { url: "https://admi.hnu.edu.cn/info/1275/5994.htm", publisher: "湖南大学", publishedAt: null },
  "10561:2025": { url: "https://xxgk.scut.edu.cn/2025/0703/c132a48307/page.htm", publisher: "华南理工大学", publishedAt: "2025-07-03" },
  "10611:2026": { url: "https://zhaosheng.cqu.edu.cn/pub/desktopend/contentpage/1197", publisher: "重庆大学", publishedAt: null },
};

if (institutions.length !== 39) throw new Error(`Expected 39 institutions, got ${institutions.length}`);

const candidatesPath = path.join(root, "data", "foundation", "sources", "qiangji-file-candidates.json");
const collectionReportPath = path.join(root, "reports", "foundation", "qiangji-file-collection.json");
const fileCandidates = JSON.parse(fs.readFileSync(candidatesPath, "utf8"));
const collectionReport = fs.existsSync(collectionReportPath)
  ? JSON.parse(fs.readFileSync(collectionReportPath, "utf8"))
  : { results: [] };
const collectionResultById = new Map(collectionReport.results.map((item) => [item.id, item]));
const coreCandidateByKey = new Map(fileCandidates
  .filter((item) => ["admission_brochure", "province_admission_standard"].includes(item.artifact_type))
  .map((item) => [`${item.institution_code}:${item.year}:${item.artifact_type}`, item]));

function inspectPdf(filePath) {
  const body = fs.readFileSync(filePath);
  if (body.length === 0) throw new Error(`Zero-byte download: ${filePath}`);
  if (body.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error(`Downloaded file is not a PDF: ${filePath}`);
  }
  return { byteSize: body.length, sha256: crypto.createHash("sha256").update(body).digest("hex") };
}

const artifactLabels = {
  admission_brochure: "招生简章",
  exam_subjects_and_format: "校测科目与形式",
  exam_arrangement: "考务安排",
  score_formula: "综合成绩折算公式",
  province_admission_standard: "分省入围或录取标准",
  test_paper: "公开试题或样题",
  answer_key: "标准答案",
  detailed_scoring_rubric: "详细评分标准与改卷尺度",
  supplementary_training_plan: "培养方案（补充材料）",
  physical_test_standard: "体质测试细则",
};

function candidateRelativePath(candidate) {
  return path.join("data", "foundation", "raw", "qiangji", String(candidate.year), candidate.institution_code, `${candidate.id}.pdf`);
}

function applyCandidate(record, candidate, { preserveVerifiedPage = false } = {}) {
  if (!candidate) return record;
  const relativePath = candidateRelativePath(candidate);
  const absolutePath = path.join(root, relativePath);
  record.download_url = candidate.download_url;
  record.publisher = candidate.publisher;
  record.provenance_level = "official_primary";
  record.rights_status = "permission_required";
  if (fs.existsSync(absolutePath)) {
    const fileInfo = inspectPdf(absolutePath);
    record.official_url = candidate.official_page ?? candidate.download_url;
    record.access_status = "public_download";
    record.collection_status = "downloaded";
    record.local_path = relativePath.replaceAll("\\", "/");
    record.mime_type = "application/pdf";
    record.byte_size = fileInfo.byteSize;
    record.sha256 = fileInfo.sha256;
    record.retrieved_at = retrievedAt;
    record.missing_reason = null;
    record.notes = "由高校官方详情页直接链接或高校官方附件域名取得，PDF魔数与SHA-256已校验；版权归原发布机构";
    return record;
  }

  const result = collectionResultById.get(candidate.id);
  const protectedByCaptcha = candidate.institution_code === "10422";
  if (!preserveVerifiedPage) {
    record.official_url = candidate.official_page ?? candidate.download_url;
    record.access_status = protectedByCaptcha ? "login_required" : "public_download";
    record.collection_status = "unavailable";
    record.missing_reason = protectedByCaptcha
      ? "山东大学官方附件接口要求人工验证码；未绕过访问控制，未取得原文件"
      : `官方附件未能取得实体文件：${result?.error ?? "尚未成功下载"}`;
    record.notes = "只保留官方来源和失败原因；未将搜索缓存、转载件或HTML错误页标为已下载";
  } else {
    record.notes = `${record.notes ?? "官方年度详情页已核验"}；另发现官方附件地址，但本轮未取得PDF实体：${result?.error ?? "尚未成功下载"}`;
  }
  return record;
}

function publisherFor(url, institution) {
  return url.includes("gaokao.chsi.com.cn") ? "阳光高考" : institution;
}

function publishedAtFromUrl(url) {
  const match = url.match(/\/(\d{4})(\d{2})(\d{2})\//);
  return match ? `${match[1]}-${match[2]}-${match[3]}` : null;
}

function annualSourceFor(inst, year) {
  if (year === 2026) {
    return {
      url: inst.current,
      publisher: publisherFor(inst.current, inst.name),
      publishedAt: publishedAtFromUrl(inst.current),
    };
  }
  return annualBrochureSources[year]?.[inst.code] ?? null;
}

function pilotStartYear(inst) {
  return pilotStartYearByCode.get(inst.code) ?? 2020;
}

function isPilotApplicable(inst, year) {
  return year >= pilotStartYear(inst);
}

function sourceSupportsArtifact(source, artifactType) {
  if (!source || source.sourceScope === "official_index") return false;
  if (source.sourceScope !== "official_summary") return true;
  if (source.url.includes("nju.edu.cn")) {
    return [
      "admission_brochure",
      "exam_subjects_and_format",
      "exam_arrangement",
      "score_formula",
      "province_admission_standard",
      "supplementary_training_plan",
    ].includes(artifactType);
  }
  return ["admission_brochure", "supplementary_training_plan"].includes(artifactType);
}

function markAnnualSection(record, source, notes) {
  if (record.collection_status === "not_applicable") return record;
  if (!sourceSupportsArtifact(source, record.artifact_type)) {
    record.access_status = source ? "public_page_only" : "not_found_on_official_site";
    record.collection_status = "unavailable";
    record.missing_reason = source?.sourceScope === "official_index"
      ? "官方年度索引已确认发布，但独立招生简章详情 URL 尚未定位；不能据索引推断正文内容"
      : "未在一手官方来源中定位到可支持该材料类型的年度正文";
    record.notes = source?.evidence ?? "未以商业转载或考生回忆材料替代";
    return record;
  }
  record.access_status = "public_page_only";
  record.collection_status = "verified_link";
  record.missing_reason = null;
  record.notes = source?.sourceScope === "official_summary"
    ? `${notes}；当前来源为高校官方摘要页，content_scope=partial_summary，不等同于完整招生简章`
    : notes;
  return record;
}

function baseRecord(inst, year, artifactType) {
  const annualSource = annualSourceFor(inst, year);
  const applicable = isPilotApplicable(inst, year);
  const preProgram = year < 2020;
  const notApplicableReasonCode = !applicable
    ? (preProgram ? "program_not_established_before_2020" : "institution_not_in_pilot_cohort")
    : null;
  const officialUrl = applicable
    ? (annualSource?.url ?? inst.archive)
    : (preProgram ? qiangjiLaunchPolicySource : pilotCohortPolicySource);
  const sourceSupported = applicable && sourceSupportsArtifact(annualSource, artifactType);
  return {
    id: `qiangji-${inst.code}-${year}-${artifactType}`,
    track: "qiangji",
    program: "强基计划",
    year,
    region_code: "CN",
    institution_code: inst.code,
    subject: "all",
    stage: "senior_high_to_undergraduate_admission",
    artifact_type: artifactType,
    title: `${inst.name}${year}年强基计划${artifactLabels[artifactType]}`,
    publisher: applicable
      ? (annualSource?.publisher ?? publisherFor(officialUrl, inst.name))
      : (preProgram ? "中华人民共和国教育部" : "阳光高考"),
    official_url: officialUrl,
    download_url: null,
    published_at: annualSource?.publishedAt ?? null,
    access_status: "public_page_only",
    rights_status: "link_only",
    collection_status: applicable ? (sourceSupported ? "verified_link" : "unavailable") : "not_applicable",
    local_path: null,
    mime_type: null,
    byte_size: null,
    sha256: null,
    retrieved_at: applicable ? (annualSource ? retrievedAt : null) : retrievedAt,
    reason_code: notApplicableReasonCode,
    missing_reason: !applicable
      ? (preProgram
        ? `强基计划制度自2020年启动，${year}年尚不存在该制度；不得把此前自主招生材料改名为强基计划`
        : `该校自${pilotStartYear(inst)}年起纳入强基计划，${year}年制度上不适用；不是材料缺失`)
      : sourceSupported
        ? null
        : annualSource?.sourceScope === "official_index"
          ? "官方索引已确认该年度招生简章发布，但独立详情 URL 尚未定位"
          : "已确认官方强基专栏，但尚未定位到该年度独立详情 URL",
    notes: !applicable
      ? (preProgram
        ? `教育部2020年强基计划启动政策：${qiangjiLaunchPolicySource}；2012—2019统一标记program_not_established_before_2020`
        : `首批36校名单与2022年新增3校依据阳光高考官方说明核验：${pilotCohortPolicySource}`)
      : annualSource?.sourceScope === "official_summary"
        ? `${annualSource.evidence}；content_scope=partial_summary`
        : sourceSupported
          ? "逐校年度独立官方招生简章详情页已核验；网页内容不等于可自由再发布"
          : annualSource?.evidence ?? "年度详情仍待从官方专栏解析；未以商业转载替代",
  };
}

const records = [];
for (const inst of institutions) {
  for (const year of years) {
    const annualSource = annualSourceFor(inst, year);
    const brochure = baseRecord(inst, year, "admission_brochure");
    applyCandidate(
      brochure,
      coreCandidateByKey.get(`${inst.code}:${year}:admission_brochure`),
      { preserveVerifiedPage: true },
    );
    records.push(brochure);

    const subjects = baseRecord(inst, year, "exam_subjects_and_format");
    markAnnualSection(subjects, annualSource, "同一年度招生简章明确给出笔试、面试、综合能力或体质测试等校测形式；不等同于完整命题大纲");
    records.push(subjects);

    const arrangement = baseRecord(inst, year, "exam_arrangement");
    markAnnualSection(arrangement, annualSource, "同一年度招生简章明确给出校考阶段、方式或时间窗口；准考证中的个人化具体场次不采集");
    records.push(arrangement);

    const formula = baseRecord(inst, year, "score_formula");
    markAnnualSection(formula, annualSource, "同一年度招生简章明确给出高考成绩与高校考核成绩的综合成绩折算规则");
    records.push(formula);

    const provincial = baseRecord(inst, year, "province_admission_standard");
    markAnnualSection(provincial, annualSource, "年度简章中的录取规则及官方公示渠道已核验；分省最低值应从后续公示拆为省级子记录，不采集个人成绩");
    const officialStandardPage = officialStandardPageSources[`${inst.code}:${year}`];
    if (officialStandardPage) {
      provincial.official_url = officialStandardPage.url;
      provincial.publisher = officialStandardPage.publisher;
      provincial.published_at = officialStandardPage.publishedAt;
      provincial.access_status = "public_page_only";
      provincial.collection_status = "verified_link";
      provincial.retrieved_at = retrievedAt;
      provincial.missing_reason = null;
      provincial.notes = "高校官方入围或录取标准公示页面已核验；页面中的分省、分专业组值尚未拆成机器可读数值，禁止用空值或零分代替";
    }
    applyCandidate(
      provincial,
      coreCandidateByKey.get(`${inst.code}:${year}:province_admission_standard`),
      { preserveVerifiedPage: true },
    );
    records.push(provincial);

    const training = baseRecord(inst, year, "supplementary_training_plan");
    training.stage = "undergraduate_training";
    markAnnualSection(training, annualSource, "招生简章中的年度培养方案章节已登记，内容包括导师制、小班化、动态进出、本研衔接或交叉培养等；这是章节级概要，不冒充独立逐专业培养方案附件");
    records.push(training);

    for (const artifactType of ["test_paper", "answer_key", "detailed_scoring_rubric"]) {
      if (!isPilotApplicable(inst, year)) {
        records.push(baseRecord(inst, year, artifactType));
        continue;
      }
      records.push({
        id: `qiangji-${inst.code}-${year}-${artifactType}`,
        track: "qiangji",
        program: "强基计划",
        year,
        region_code: "CN",
        institution_code: inst.code,
        subject: "all",
        stage: "senior_high_to_undergraduate_admission",
        artifact_type: artifactType,
        title: `${inst.name}${year}年强基计划${artifactLabels[artifactType]}`,
        publisher: inst.name,
        official_url: inst.archive,
        download_url: null,
        published_at: null,
        access_status: "not_found_on_official_site",
        rights_status: "unknown",
        collection_status: "unavailable",
        local_path: null,
        mime_type: null,
        byte_size: null,
        sha256: null,
        retrieved_at: retrievedAt,
        missing_reason: artifactType === "test_paper"
          ? "一手来源未发现高校公开完整校测试卷或官方样题；排除考生回忆版和培训机构题"
          : artifactType === "answer_key"
            ? "一手来源未发现与完整校测试卷配套的官方标准答案"
            : "一手来源通常只公开成绩权重、折算公式、合格线或录取线，未公开逐题给分点、面试量表或内部改卷尺度",
        notes: "仅核对教育部、阳光高考、高校官网和省级招生考试机构官方来源；明确排除考生回忆版、培训机构材料和个人信息",
      });
    }
  }
}

for (const candidate of fileCandidates.filter((item) => !["admission_brochure", "province_admission_standard"].includes(item.artifact_type))) {
  const record = {
    id: candidate.id,
    track: "qiangji",
    program: "强基计划",
    year: candidate.year,
    region_code: "CN",
    institution_code: candidate.institution_code,
    subject: candidate.subject,
    stage: candidate.artifact_type === "supplementary_training_plan"
      ? "undergraduate_training"
      : "senior_high_to_undergraduate_admission",
    artifact_type: candidate.artifact_type,
    title: candidate.title,
    publisher: candidate.publisher,
    official_url: candidate.official_page ?? candidate.download_url,
    download_url: candidate.download_url,
    published_at: null,
    access_status: "public_download",
    rights_status: "permission_required",
    collection_status: "unavailable",
    local_path: null,
    mime_type: null,
    byte_size: null,
    sha256: null,
    retrieved_at: retrievedAt,
    missing_reason: "尚未取得官方实体文件",
    notes: "官方附件候选；只有通过PDF魔数校验并实际落盘后才标记为downloaded",
  };
  applyCandidate(record, candidate);
  records.push(record);
}

function readExistingManifest(filePath) {
  if (!fs.existsSync(filePath)) return [];
  return fs.readFileSync(filePath, "utf8")
    .split(/\r?\n/)
    .filter((line) => line.trim().length > 0)
    .map((line, index) => {
      const record = JSON.parse(line);
      if (!record.id) throw new Error(`Existing manifest row ${index + 1} has no id: ${filePath}`);
      return record;
    });
}

function mergeWithoutDeleting(generatedRecords, existingRecords) {
  const existingById = new Map(existingRecords.map((record) => [record.id, record]));
  const generatedIds = new Set();
  for (let index = 0; index < generatedRecords.length; index += 1) {
    const generated = generatedRecords[index];
    if (generatedIds.has(generated.id)) throw new Error(`Generated duplicate id: ${generated.id}`);
    generatedIds.add(generated.id);
    generatedRecords[index] = { ...(existingById.get(generated.id) ?? {}), ...generated };
  }
  for (const existing of existingRecords) {
    if (!generatedIds.has(existing.id)) generatedRecords.push(existing);
  }
}

mergeWithoutDeleting(records, existingManifestRecords);
fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
fs.writeFileSync(manifestPath, `${records.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");

const annualCoverage = institutions.flatMap((inst) => years.map((year) => {
  const source = annualSourceFor(inst, year);
  const applicable = isPilotApplicable(inst, year);
  const preProgram = year < 2020;
  return {
    id: `qiangji-annual-source-${inst.code}-${year}`,
    institution_code: inst.code,
    institution_name: inst.name,
    year,
    applicable,
    pilot_start_year: pilotStartYear(inst),
    reason_code: !applicable
      ? (preProgram ? "program_not_established_before_2020" : "institution_not_in_pilot_cohort")
      : null,
    coverage_status: !applicable
      ? "not_applicable"
      : source?.sourceScope === "official_index"
        ? "official_index_only"
        : source?.sourceScope === "official_summary"
          ? "official_summary_only"
          : source
            ? "full_official_brochure"
            : "missing_official_detail",
    official_url: applicable
      ? (source?.url ?? inst.archive)
      : (preProgram ? qiangjiLaunchPolicySource : pilotCohortPolicySource),
    publisher: applicable ? (source?.publisher ?? inst.name) : (preProgram ? "中华人民共和国教育部" : "阳光高考"),
    published_at: source?.publishedAt ?? null,
    evidence: applicable
      ? (source?.evidence ?? null)
      : (preProgram
        ? `强基计划制度自2020年启动；${year}年为program_not_established_before_2020`
        : `该校自${pilotStartYear(inst)}年加入强基计划；此前为institution_not_in_pilot_cohort`),
    verified_at: verifiedAt,
  };
}));

const officialPageFacts = officialPageFactGroups.flatMap((group) => group.values.map((value, index) => {
  const [regionCode, maybeSubject, maybeValue] = value;
  const hasSubject = value.length === 3;
  return {
    id: `qiangji-page-fact-${group.institution_code}-${group.year}-${group.metric}-${regionCode}-${index + 1}`,
    institution_code: group.institution_code,
    institution_name: group.institution_name,
    year: group.year,
    region_code: regionCode,
    subject_scope: hasSubject ? maybeSubject : group.subject_scope,
    metric: group.metric,
    value: hasSubject ? maybeValue : maybeSubject,
    unit: "score",
    source_url: group.source_url,
    provenance_level: "official_primary",
    extraction_scope: "official_html_or_official_pdf_page",
    verified_at: verifiedAt,
  };
}));

fs.mkdirSync(path.dirname(annualCoveragePath), { recursive: true });
fs.writeFileSync(annualCoveragePath, `${annualCoverage.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");
fs.writeFileSync(officialPageFactsPath, `${officialPageFacts.map((record) => JSON.stringify(record)).join("\n")}\n`, "utf8");

const byStatus = Object.entries(records.reduce((acc, item) => {
  acc[item.collection_status] = (acc[item.collection_status] ?? 0) + 1;
  return acc;
}, {})).sort((a, b) => a[0].localeCompare(b[0]));
const historicalAnnualSources = Object.values(annualBrochureSources).flatMap((entries) => Object.values(entries));
const chsiAnnualDetailCount = historicalAnnualSources.filter((source) => source.publisher === "阳光高考").length;
const otherOfficialAnnualDetailCount = historicalAnnualSources.length - chsiAnnualDetailCount;
const provinceValuesPath = path.join(root, "data", "foundation", "mappings", "qiangji-province-standards.jsonl");
const provinceValues = fs.existsSync(provinceValuesPath)
  ? fs.readFileSync(provinceValuesPath, "utf8").split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line))
  : [];
const provinceValueGroups = new Set(provinceValues.map((item) => `${item.institution_code}:${item.year}:${item.region_code}`));
const provinceRegistryRecords = records.filter((item) =>
  item.artifact_type === "province_admission_standard"
  && ["downloaded", "verified_link"].includes(item.collection_status)
);
const provincePlaceholderSlots = provinceRegistryRecords.length * 31 - provinceValueGroups.size;
const unavailableCount = records.filter((item) => item.collection_status === "unavailable").length;

const report = `# 强基计划基础资料实际采集报告

生成日期：${verifiedAt}

## 范围与口径

- 统一存档窗口为 2012—2026；强基计划制度实际窗口为 2020—2026，2012—2019 全部明确标为 not_applicable。
- 主键口径为“高校 × 年份 × 材料类型”；强基校测由高校组织，不存在每省一套强基考纲。
- 分省字段只用于分省计划、入围线和录取标准；当前清单统一使用全国代码 CN，表示来源页可能覆盖多个省份，后续解析表格时再拆为省级子记录。
- 只使用教育部、阳光高考、高校招生官网或省级招生考试机构官网。不使用考生回忆题、培训机构题、商业转载或个人成绩。

## 权威总入口

- 教育部《教育部关于在部分高校开展基础学科招生改革试点工作的意见》（教学〔2020〕1号）：https://www.moe.gov.cn/srcsite/A15/moe_776/s3258/202001/t20200115_415589.html
- 阳光高考强基计划报考指南与39校索引：https://gaokao.chsi.com.cn/gkzt/jcxkzs

## 清单结果

- JSONL 条目：${records.length}
- 高校数：${institutions.length}
- 年份：${years.join("、")}
- 2022—2025 年独立年度招生简章详情：${historicalAnnualSources.length} 条，其中阳光高考 ${chsiAnnualDetailCount} 条，高校或省级招生考试机构官方页 ${otherOfficialAnnualDetailCount} 条。
- 核心材料类型：admission_brochure、exam_subjects_and_format、exam_arrangement、score_formula、province_admission_standard、test_paper、answer_key、detailed_scoring_rubric。
- 官方实体候选：${fileCandidates.length} 条；实际下载状态由文件魔数和 SHA-256 自动判定。
- 补充材料包括逐专业培养方案和体质测试细则；它们与校测试卷、答案、逐题评分细则分开建模。

### collection_status 统计

${byStatus.map(([status, count]) => `- ${status}: ${count}`).join("\n")}

## 已下载并校验的官方实体文件

${records.filter((item) => item.collection_status === "downloaded").map((item) => `- ${item.publisher} ${item.year} ${item.artifact_type}: \`${item.local_path}\`，${item.mime_type}，${item.byte_size} 字节，SHA-256 \`${item.sha256}\`，来源 ${item.official_url}`).join("\n")}

下载仅用于来源留档与校验，版权仍归原发布机构。数据库对外默认展示结构化事实、短摘要和原始链接，不直接重新发布整份文件。

## 已结构化的分省录取最低综合成绩

- 已从 4 份高校官方 PDF 提取 ${provinceValues.length} 条真实数值，覆盖 ${new Set(provinceValues.map((item) => item.institution_code)).size} 所高校、${new Set(provinceValues.map((item) => item.region_code)).size} 个省份、${provinceValueGroups.size} 个“学校 × 年份 × 省份”组合。
- 每条均保留学校、年份、省份、专业/科类、最低综合成绩、PDF 原始行、页码、source_record_id、文件 SHA-256 和 review_status；映射文件为 \`data/foundation/mappings/qiangji-province-standards.jsonl\`。
- 其余 ${provincePlaceholderSlots} 个适用“学校 × 年份 × 省份”记录仍是明确标注的 document-only 占位槽，不是分数；2012—2019 的 not_applicable 年份不计入分省占位。数据库导入时，${provinceValues.length} 条真实数值会替换其对应的 ${provinceValueGroups.size} 个占位槽。

## 公开性与缺失结论

1. 2022—2026 年 39 校招生简章均已登记逐校、逐年度独立官方详情 URL；没有用学校栏目首页冒充年度详情页。
2. 年度招生简章中明确出现的校测科目与形式、综合成绩折算规则、校考阶段或时间窗口均登记为 verified_link；“未单独发布附件”不再被误记为 unavailable。
3. 本轮一手来源检索没有发现适用高校年度公开的完整校测试卷、配套标准答案或逐题评分细则；制度前年份统一标为 not_applicable，不计入 unavailable。
4. 高校公开的“综合成绩折算公式”“笔试合格线”“分省录取最低分”不是详细评分标准或改卷尺度，数据库必须分开建模。
5. 部分分省标准只在强基报名平台向本人显示。此类数据保持链接级记录，不采集考生姓名、报名号、身份证号或个人成绩。
6. 山东大学附件接口要求人工验证码，未绕过访问控制；西北工业大学 2022 简章旧附件返回 404；这些候选均保留逐项失败原因且不标为 downloaded。
7. unavailable 总计 ${unavailableCount} 条；404/502 的核心候选仍有年度官方网页可核验，因此保持 verified_link 而不是伪报 downloaded。

## 完成度说明

本次完成的是可审计的来源级基础清单与实体样本采集：39 校覆盖 2012—2026 全部15个存档年度，其中2012—2019为制度前 not_applicable，2020—2026按实际试点高校采集。2022—2025 年 156 份年度招生简章均已解析到独立官方详情 URL；4 份可可靠解析的官方录取标准 PDF 已拆出 143 条分省/专业数值。其余链接级页面中的专业、校测方式、公式和省份规则仍需继续字段化；当前 verified_link 表示来源已核验，不表示整页内容已获得再发布许可。

## 版权与使用规则

- 教育部政策文件保留发文机关、文号和原始链接。
- 高校网页、附件和阳光高考内容即使公开可访问，版权仍归原发布机构；默认只保存元数据、结构化事实、必要短摘要、URL、抓取日期和哈希。
- 未获得明确许可时，不镜像公开传播高校 PDF、试卷或答案。
- 非官方回忆题、培训机构整理题、泄露材料和个人信息不得进入权威基础层。
`;

const coverageCounts = Object.fromEntries(Object.entries(annualCoverage.reduce((acc, item) => {
  acc[item.coverage_status] = (acc[item.coverage_status] ?? 0) + 1;
  return acc;
}, {})).sort());
const preProgramCoverage = annualCoverage.filter((item) => item.year < 2020);
const preProgramRecords = records.filter((item) => item.year < 2020);
const launchCoverage = annualCoverage.filter((item) => [2020, 2021].includes(item.year));
const launchFull = launchCoverage.filter((item) => item.coverage_status === "full_official_brochure").length;
const launchSummary = launchCoverage.filter((item) => item.coverage_status === "official_summary_only").length;
const launchIndex = launchCoverage.filter((item) => item.coverage_status === "official_index_only").length;
const launchNotApplicable = launchCoverage.filter((item) => item.coverage_status === "not_applicable").length;
const downloaded = records.filter((item) => item.collection_status === "downloaded");
const assessmentUnavailable = records.filter((item) => ["test_paper", "answer_key", "detailed_scoring_rubric"].includes(item.artifact_type) && item.collection_status === "unavailable");
const launchReport = `# 强基计划基础资料采集报告（统一存档窗口与制度实际窗口）

生成日期：${verifiedAt}

## 结论

- 统一存档窗口为 2012—2026；强基计划制度窗口为 2020—2026，不把 2019 年及以前自主招生改名为强基计划。
- 2012—2019 共 ${preProgramCoverage.length} 个“学校×年份”和 ${preProgramRecords.length} 条“学校×年份×材料类型”全部标为 not_applicable，reason_code=program_not_established_before_2020。
- 2020—2021 只有首批 36 校适用；东北大学、湖南大学、西北农林科技大学自 2022 年加入。两年共 ${launchNotApplicable} 个“学校×年份”明确标为 not_applicable，而不是缺失。
- 2020—2021 的 72 个适用“学校×年份”中，已定位 ${launchFull} 个完整官方招生简章详情，另有 ${launchSummary} 个高校官方摘要、${launchIndex} 个仅能确认发布事实的官方索引。索引页没有被冒充成完整正文。
- 全窗口共 ${records.length} 条强基材料记录；状态统计：${byStatus.map(([status, count]) => `${status}=${count}`).join("，")}。
- 官方未公开的完整校测试卷、配套标准答案、逐题评分细则/内部改卷尺度共 ${assessmentUnavailable.length} 条，全部明确 unavailable；未使用考生回忆题、培训机构材料或泄露材料补洞。

## 年度来源覆盖

- 39 校 × 2012—2026 共 ${annualCoverage.length} 个年度来源槽位：${Object.entries(coverageCounts).map(([status, count]) => `${status}=${count}`).join("，")}。
- 逐年、逐校来源映射：\`data/foundation/mappings/qiangji-annual-source-coverage.jsonl\`。
- 首批 36 校与 2022 年新增 3 校依据阳光高考官方说明：${pilotCohortPolicySource}
- 2020—2021 尚未取得独立完整详情的项目保留为 official_summary_only 或 official_index_only，并附证据说明；不以商业转载替代。

## 已结构化的真实分数

- 本轮从北京理工大学 2020、中国农业大学 2020、吉林大学 2021、国防科技大学 2021 的官方公示页结构化 ${officialPageFacts.length} 条真实分省/分专业数值，写入 \`data/foundation/mappings/qiangji-2020-2021-official-page-facts.jsonl\`。
- 原有可哈希回链的官方 PDF 分省标准仍保留 ${provinceValues.length} 条真实数值，写入 \`data/foundation/mappings/qiangji-province-standards.jsonl\`；本轮没有把网页值伪装成已下载 PDF 值。
- 分省入围高考分、综合录取分、综合成绩折算公式、逐题评分细则是不同指标，数据库不得混列。

## 培养方案与校测信息

- 每个适用“学校×年份”均建立招生简章、校测科目与形式、考务安排、综合成绩公式、分省标准、培养方案章节、试卷、答案、详细评分细则 9 类槽位。
- 培养方案章节只标为章节级概要；高校另发的逐专业培养方案 PDF 继续作为 supplementary_training_plan 独立附件，不用概要冒充完整附件。
- 招生简章通常公开笔试/面试/体育测试形式、时间窗口和综合成绩权重，但这不等于完整命题大纲、试卷、答案或内部面试量表。

## 实体与版权核验

- 当前 downloaded=${downloaded.length}。生成器对每个落盘 PDF 校验非零字节、\`%PDF-\` 文件签名并重算 SHA-256；HTML 错误页不会被标为 downloaded。
- 下载实体及已有提取文本位于 \`data/foundation/raw/qiangji\` 与 \`data/foundation/extracted/qiangji\`。高校网页和附件版权归原发布机构，默认对外提供结构化事实、短摘要和官方原链，不镜像公开传播整份材料。
- 山东大学验证码保护、404/502 或网络不可达项目保留逐项失败原因，不绕过访问控制。
`;

fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, launchReport, "utf8");

console.log(JSON.stringify({ manifestPath, reportPath, records: records.length, institutions: institutions.length, years }));
