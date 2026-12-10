import React, { useEffect } from 'react';
import { X } from 'lucide-react';

// Os trechos REAIS das nossas conversas e os números NÃO ficam aqui (o código é público):
// eles vêm do script do Google (nuvem/Conteudo.gs) só depois da senha certa.
// Formato de cada bloco: { app: 'ig'|'wa', data, titulo, msgs: [[quem (1 ele / 0 ela), texto, hora]] }

function Bloco({ b }) {
  return (
    <div className={`ch-bloco ${b.app}`}>
      <div className="ch-top"><span className="ch-app">{b.app === 'ig' ? 'Instagram' : 'WhatsApp'}</span><span>{b.data}</span></div>
      {b.titulo && <p className="ch-tit">{b.titulo}</p>}
      <div className="ch-msgs">
        {b.msgs.map(([s, t, h], i) => (
          <div key={i} className={`ch-row ${s ? 'out' : ''} ${i === 0 || b.msgs[i - 1][0] !== s ? 'gap' : ''}`}>
            <div className="ch-b">{t}<span className="ch-h">{h}</span></div>
          </div>
        ))}
      </div>
    </div>
  );
}

function useEsc(onClose) {
  useEffect(() => { const k = (e) => e.key === 'Escape' && onClose(); addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, [onClose]);
}

export function ChatModal({ blocos = [], onClose }) {
  useEsc(onClose);
  return (
    <div className="ch-modal" role="dialog" aria-label="Trechos das nossas conversas" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ch-sheet">
        <header><b>Do nosso chat 💬</b><button onClick={onClose} aria-label="Fechar"><X size={20} /></button></header>
        <div className="ch-scroll">{blocos.map((b, i) => <Bloco key={i} b={b} />)}</div>
      </div>
    </div>
  );
}

export function Numeros({ numeros = [], quebra, intro = 'Desde a primeira mensagem:', onClose }) {
  useEsc(onClose);
  return (
    <div className="ch-modal" role="dialog" aria-label="Nossos números" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="ch-sheet">
        <header><b>Nossos números ♡</b><button onClick={onClose} aria-label="Fechar"><X size={20} /></button></header>
        <div className="ch-scroll">
          <p className="nm-intro">{intro}</p>
          <div className="nm-grid">{numeros.map(([n, l]) => <div key={l} className="nm"><strong>{n}</strong><span>{l}</span></div>)}</div>
          <p className="nm-intro">E, como eu já te disse uma vez:</p>
          {quebra && <Bloco b={quebra} />}
          <p className="nm-foot">E por tudo isso, obrigado, Deus. 🙏</p>
        </div>
      </div>
    </div>
  );
}
