/* 最小预加载：暴露版本号 + 一键导出 PDF + 内置 OCR，不开放其他 Node 能力 */
const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("zhipiDesktop", Object.freeze({
  isDesktop: true,
  platform: process.platform,
  /* 一键导出 PDF：把报告 HTML 交给主进程排版并保存，返回 {ok, filePath} */
  exportPdf: (payload) => ipcRenderer.invoke("export-pdf", payload),
  /* 内置 OCR：主进程内跑 PP-OCRv4，随软件启动，无需另开服务 */
  ocr: (payload) => ipcRenderer.invoke("ocr-image", payload)
}));