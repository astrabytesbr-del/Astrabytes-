import React from 'react';
import Atendimento from '../Atendimento.jsx';

/* WhatsApp: a mesma tela de conversas, recortada no canal.
   Uma tela de conversa só — o canal é filtro, não outro app. */
export default function Whatsapp(props) {
  return <Atendimento {...props} canalFixo="WhatsApp" />;
}
