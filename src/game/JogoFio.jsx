import React, { useEffect, useRef } from 'react';
import { createGame } from './fio';

// Segundo minijogo ("Fio Vermelho"). Também só é baixado quando alguém o abre.
export default function Fio({ texts, onClose, onFall }) {
  const ref = useRef(null);
  useEffect(() => {
    const g = createGame(ref.current, { texts, onClose, onFall });
    return () => g.destroy();
  }, []); // eslint-disable-line
  return <div className="game"><canvas ref={ref} /></div>;
}
