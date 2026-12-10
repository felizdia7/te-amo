import React, { useEffect, useRef } from 'react';
import { createGame } from './engine';

// Minijogo escondido. Só é carregado (import dinâmico) quando alguém o abre.
export default function Game({ texts, photos, onClose, onFall }) {
  const ref = useRef(null), g = useRef(null);
  useEffect(() => {
    g.current = createGame(ref.current, { texts, photos, onClose, onFall });
    return () => g.current.destroy();
  }, []); // eslint-disable-line
  const chave = JSON.stringify(photos || []);
  useEffect(() => { g.current?.setPhotos(photos); }, [chave]); // eslint-disable-line
  return <div className="game"><canvas ref={ref} /></div>;
}
