// Conversor Markdown → HTML mínimo y SEGURO para las políticas del sitio
// (contenido propio, en el servidor; no agrega JavaScript al navegador).
// Soporta: # ## ###, párrafos, listas con "-" o "*" (con un nivel anidado por
// 2 espacios), listas numeradas "1.", **negrita** y [enlaces](/internos o
// https://). Elimina siempre los comentarios <!-- --> (notas internas de
// revisión que NUNCA deben mostrarse). Todo el texto se escapa.

const ESC: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
function escapar(t: string): string {
  return t.replace(/[&<>"']/g, (c) => ESC[c]);
}

/** Quita los comentarios HTML (también los de varias líneas). */
export function quitarComentarios(md: string): string {
  return md.replace(/<!--[\s\S]*?-->/g, "");
}

function enLinea(t: string): string {
  let s = escapar(t);
  s = s.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, texto: string, url: string) => {
    const u = url.replace(/&amp;/g, "&");
    if (/^\/(?!\/)[A-Za-z0-9/_#?=&.-]*$/.test(u)) return `<a href="${escapar(u)}">${texto}</a>`;
    if (/^https:\/\/[A-Za-z0-9.-]+(\/[A-Za-z0-9/_#?=&.%-]*)?$/.test(u)) return `<a href="${escapar(u)}" rel="noopener noreferrer" target="_blank">${texto}</a>`;
    return texto; // URL no permitida: solo el texto
  });
  return s;
}

export type Documento = { titulo: string; html: string; texto: string };

/** Convierte el Markdown. El primer "# " se devuelve como `titulo` (no va en el HTML). */
export function markdownAHtml(md: string): Documento {
  const lineas = quitarComentarios(md).replace(/\r\n?/g, "\n").split("\n");
  const out: string[] = [];
  let titulo = "";
  let parrafo: string[] = [];
  let lista: { tipo: "ul" | "ol"; items: { texto: string; sub: string[] }[] } | null = null;

  const cerrarParrafo = () => {
    if (parrafo.length) out.push(`<p>${enLinea(parrafo.join(" "))}</p>`);
    parrafo = [];
  };
  const cerrarLista = () => {
    if (!lista) return;
    const items = lista.items
      .map((i) => `<li>${enLinea(i.texto)}${i.sub.length ? `<ul>${i.sub.map((s) => `<li>${enLinea(s)}</li>`).join("")}</ul>` : ""}</li>`)
      .join("");
    out.push(`<${lista.tipo}>${items}</${lista.tipo}>`);
    lista = null;
  };

  for (const cruda of lineas) {
    const l = cruda.replace(/\s+$/, "");
    if (!l.trim()) {
      cerrarParrafo();
      cerrarLista();
      continue;
    }
    const h = /^(#{1,3}) (.+)$/.exec(l);
    if (h) {
      cerrarParrafo();
      cerrarLista();
      if (h[1] === "#" && !titulo) titulo = h[2].trim();
      else out.push(`<h${h[1].length === 1 ? 2 : h[1].length}>${enLinea(h[2].trim())}</h${h[1].length === 1 ? 2 : h[1].length}>`);
      continue;
    }
    const sub = /^ {2,}[-*] (.+)$/.exec(l);
    if (sub && lista && lista.items.length) {
      lista.items[lista.items.length - 1].sub.push(sub[1]);
      continue;
    }
    const ul = /^[-*] (.+)$/.exec(l);
    const ol = /^\d+\. (.+)$/.exec(l);
    if (ul || ol) {
      cerrarParrafo();
      const tipo = ul ? "ul" : "ol";
      if (lista && lista.tipo !== tipo) cerrarLista();
      if (!lista) lista = { tipo, items: [] };
      lista.items.push({ texto: (ul ?? ol)![1], sub: [] });
      continue;
    }
    cerrarLista();
    parrafo.push(l.trim());
  }
  cerrarParrafo();
  cerrarLista();
  const html = out.join("\n");
  return { titulo, html, texto: html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim() };
}
