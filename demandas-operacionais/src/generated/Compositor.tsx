// Campo de comentário com menção (@): lista usuários enquanto digita e envia a menção no formato do monday.
import { useMemo, useRef, useState } from 'react';
import { Send } from 'lucide-react';
import type { Usuario } from './api';
import { Avatar, cx } from './ui';

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type Envio = { html: string; mencoes: string[] };

/** Texto com "@Nome" vira HTML com links de menção; devolve também os ids mencionados. */
export function montarEnvio(texto: string, marcados: Map<string, string>, conta: string): Envio {
  const nomes = [...marcados.keys()].filter((n) => texto.includes(`@${n}`)).sort((a, b) => b.length - a.length);
  const ids = new Set<string>();
  const html = texto.split('\n').map((linha) => {
    let out = esc(linha);
    for (const n of nomes) {
      const id = marcados.get(n)!;
      const alvo = esc(`@${n}`);
      if (!out.includes(alvo)) continue;
      ids.add(id);
      const link = `<a class="user_mention_editor router" href="https://${conta}.monday.com/users/${id}" data-mention-type="User" data-mention-id="${id}" target="_blank" rel="noopener noreferrer">@${esc(n)}</a>`;
      out = out.split(alvo).join(link);
    }
    return `<p>${out}</p>`;
  }).join('');
  return { html, mencoes: [...ids] };
}

export function Compositor({ usuarios, conta, placeholder, rotulo = 'Enviar', variante = 'card', autoFocus, onEnviar }: {
  usuarios: Usuario[]; conta: string; placeholder: string; rotulo?: string; variante?: 'card' | 'muted'; autoFocus?: boolean;
  onEnviar: (e: Envio) => Promise<void>;
}) {
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [busca, setBusca] = useState<{ ini: number; q: string } | null>(null);
  const [sel, setSel] = useState(0);
  const marcados = useRef(new Map<string, string>());
  const ref = useRef<HTMLTextAreaElement>(null);

  const opcoes = useMemo(() => {
    if (!busca) return [];
    const q = norm(busca.q);
    return usuarios.filter((u) => !q || norm(u.name).split(/[\s.]+/).some((p) => p.startsWith(q)) || norm(u.name).startsWith(q)).slice(0, 6);
  }, [busca, usuarios]);

  const detectar = (valor: string, cursor: number) => {
    const antes = valor.slice(0, cursor);
    const m = antes.match(/(^|\s)@([^\s@]{0,30}(?: [^\s@]{0,30})?)$/);
    if (m) { setBusca({ ini: cursor - m[2].length - 1, q: m[2] }); setSel(0); } else setBusca(null);
  };

  const escolher = (u: Usuario) => {
    if (!busca) return;
    const cursor = ref.current?.selectionStart ?? texto.length;
    const novo = `${texto.slice(0, busca.ini)}@${u.name} ${texto.slice(cursor)}`;
    marcados.current.set(u.name, u.id);
    setTexto(novo);
    setBusca(null);
    const pos = busca.ini + u.name.length + 2;
    requestAnimationFrame(() => { ref.current?.focus(); ref.current?.setSelectionRange(pos, pos); });
  };

  const enviar = async () => {
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    try {
      await onEnviar(montarEnvio(texto.trim(), marcados.current, conta));
      setTexto('');
      marcados.current.clear();
    } finally { setEnviando(false); }
  };

  return (
    <div className="flex gap-2">
      <div className="relative flex-1">
        <textarea
          ref={ref}
          autoFocus={autoFocus}
          value={texto}
          rows={2}
          placeholder={placeholder}
          onChange={(e) => { setTexto(e.target.value); detectar(e.target.value, e.target.selectionStart); }}
          onClick={(e) => detectar(texto, e.currentTarget.selectionStart)}
          onBlur={() => setTimeout(() => setBusca(null), 150)}
          onKeyDown={(e) => {
            if (busca && opcoes.length) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSel((sel + 1) % opcoes.length); return; }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSel((sel - 1 + opcoes.length) % opcoes.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); escolher(opcoes[sel]); return; }
              if (e.key === 'Escape') { e.preventDefault(); setBusca(null); return; }
            }
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); void enviar(); }
          }}
          className={cx('block w-full resize-y rounded-xl px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary/40',
            variante === 'card' ? 'bg-card shadow-sm dark:ring-1 dark:ring-white/[0.06]' : 'bg-muted')}
        />
        {busca && opcoes.length > 0 && (
          <div className="anim-aparecer absolute left-0 right-0 top-full z-50 mt-1 overflow-hidden rounded-xl bg-card py-1 shadow-lg ring-1 ring-black/5 dark:ring-white/10">
            {opcoes.map((u, i) => (
              <button
                key={u.id}
                onMouseDown={(e) => { e.preventDefault(); escolher(u); }}
                onMouseEnter={() => setSel(i)}
                className={cx('flex w-full items-center gap-2 px-3 py-1.5 text-left text-sm', i === sel && 'bg-muted')}
              >
                <Avatar nome={u.name} size={20} />{u.name}
              </button>
            ))}
          </div>
        )}
      </div>
      <button
        disabled={!texto.trim() || enviando}
        onClick={enviar}
        className="pressionar inline-flex items-center gap-1 self-end rounded-xl bg-foreground px-3.5 py-2 text-sm font-medium text-background disabled:opacity-50"
      ><Send className="h-3.5 w-3.5" />{enviando ? '...' : rotulo}</button>
    </div>
  );
}
