import type { DeepPartial, Styles } from "klinecharts";

/** Edit this object to restyle the KLineChart. Colors stay on the black desk. */
const ink = "#f5f5f7";
const muted = "#8a8a93";
const faint = "rgba(255,255,255,0.06)";
const up = "#3DDC84";
const down = "#FF5C73";

export const equirouteKlineStyles = {
  grid: {
    show: true,
    horizontal: { show: true, size: 1, color: faint, style: "dashed", dashedValue: [3, 3] },
    vertical: { show: true, size: 1, color: faint, style: "dashed", dashedValue: [3, 3] },
  },
  candle: {
    type: "candle_solid",
    bar: {
      upColor: up,
      downColor: down,
      noChangeColor: muted,
      upBorderColor: up,
      downBorderColor: down,
      noChangeBorderColor: muted,
      upWickColor: up,
      downWickColor: down,
      noChangeWickColor: muted,
    },
    priceMark: {
      high: { show: true, color: muted, textSize: 10, textFamily: "JetBrains Mono, ui-monospace, monospace" },
      low: { show: true, color: muted, textSize: 10, textFamily: "JetBrains Mono, ui-monospace, monospace" },
      last: {
        show: true,
        upColor: up,
        downColor: down,
        noChangeColor: muted,
        line: { show: true, style: "dashed", dashedValue: [4, 4], size: 1 },
        text: { show: true, color: "#050506", size: 11, family: "JetBrains Mono, ui-monospace, monospace", weight: "bold" },
      },
    },
    tooltip: {
      showRule: "always",
      showType: "standard",
      defaultValue: "—",
      text: { size: 11, family: "JetBrains Mono, ui-monospace, monospace", color: muted },
      custom: [
        { title: "time", value: "{time}" },
        { title: "open", value: "{open}" },
        { title: "high", value: "{high}" },
        { title: "low", value: "{low}" },
        { title: "close", value: "{close}" },
      ],
    },
  },
  indicator: {
    lines: [{ color: "rgba(255,255,255,0.55)", size: 1 }],
    tooltip: { showRule: "follow_cross", text: { color: muted, size: 11 } },
  },
  xAxis: {
    axisLine: { color: faint },
    tickText: { color: muted, size: 11, family: "JetBrains Mono, ui-monospace, monospace" },
  },
  yAxis: {
    axisLine: { color: faint },
    tickText: { color: muted, size: 11, family: "JetBrains Mono, ui-monospace, monospace" },
  },
  separator: { color: "#050506" },
  crosshair: {
    show: true,
    horizontal: {
      show: true,
      line: { show: true, color: "rgba(61,220,132,0.35)", size: 1, style: "dashed", dashedValue: [4, 4] },
      text: { show: true, color: "#050506", backgroundColor: up, size: 11, family: "JetBrains Mono, ui-monospace, monospace" },
    },
    vertical: {
      show: true,
      line: { show: true, color: "rgba(255,255,255,0.18)", size: 1, style: "dashed", dashedValue: [4, 4] },
      text: { show: true, color: ink, backgroundColor: "#1c1c20", size: 11, family: "JetBrains Mono, ui-monospace, monospace" },
    },
  },
  overlay: {
    line: { color: up, size: 1, style: "dashed", dashedValue: [4, 4] },
  },
} as DeepPartial<Styles>;
