// シェア用ページの共通スクリプト。URL パラメータは検証してから textContent で表示する。
import { parseResultParams, resultLine } from '../js/share.js';

const result = parseResultParams(location.search);
if (result) {
  const el = document.getElementById('result');
  el.textContent = resultLine(result);
  el.hidden = false;
}
