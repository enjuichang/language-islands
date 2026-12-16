// Small DOM helpers shared by the page modules.
export const $ = id => document.getElementById(id);
export function element(tag, content, className) {
  const node = document.createElement(tag);
  if (content !== undefined) node.textContent = content;
  if (className) node.className = className;
  return node;
}
export function button(label, action, className) {
  const node = element("button",label,className);
  node.type = "button";
  node.onclick = action;
  return node;
}
export function language(node, lang) { if (lang) node.lang = lang; return node; }
