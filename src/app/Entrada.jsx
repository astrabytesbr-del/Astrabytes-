import React, { useEffect, useState } from 'react';
import { LogIn, KeyRound, Laptop } from 'lucide-react';
import { NcPanel, NcButton, NcScreenTitle } from '../neo';
import { NcTexto, NcEmail } from '../neo/NcFields.jsx';
import { supabasePronto, supabaseErroConfig, entrar, sair, perfilAtual } from '../dados/supabase.js';
import { store, CURRENT_USER } from '../dados/store.js';
import { encerrarSessao } from '../dados/sessao.js';

/* =========================================================
   ENTRADA — só existe quando o Supabase está configurado
   =========================================================
   Sem chaves em .env.local, `useSessao` já nasce pronta em modo
   local e esta tela nunca aparece.

   Com chaves, usa o mesmo login do RainByte (Supabase Auth +
   public.users) e liga o store na org da pessoa.
   ========================================================= */

const ehMaquinaLocal = typeof location !== 'undefined' && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

const PAPEIS = { ADMIN: 'Administrador', GESTOR: 'Gestor', COLABORADOR: 'Colaborador', SUPORTE: 'Suporte', FINANCEIRO: 'Financeiro' };

function aplicarPerfil(perfil) {
  if (!perfil) return;
  if (perfil.nome) CURRENT_USER.nome = perfil.nome;
  if (perfil.papel) CURRENT_USER.papel = PAPEIS[perfil.papel] || perfil.papel;
  // Liga o login à pessoa da Equipe (public.users.colaborador_id): é quem
  // assume atendimentos, recebe tarefas e aparece como autor.
  if (perfil.colaborador_id) CURRENT_USER.colaborador_id = perfil.colaborador_id;
}

/** Diz o que falta, em vez de um "não deu" genérico. */
function motivoDoErro(e) {
  const m = `${e?.code || ''} ${e?.message || ''}`;
  if (/invalid.*(credential|login)/i.test(m)) return 'E-mail ou senha não conferem. O login é o usuário criado em Authentication → Users deste projeto (não a conta do site do Supabase).';
  if (/email not confirmed/i.test(m)) return 'Este e-mail ainda não foi confirmado. No Supabase: Authentication → Users → … → Confirm user (ou crie marcando "Auto Confirm User").';
  if (/PGRST205|42P01|does not exist|could not find the table/i.test(m)) return 'O banco ainda não tem as tabelas do app. Rode "npm run banco:interno" e tente de novo.';
  if (/Seu usuário/.test(m)) return 'Seu login existe, mas ainda não está ligado à empresa. Rode bancos/interno/primeiro_acesso.sql (com o seu e-mail) no SQL Editor.';
  if (/42501|permission denied|row-level security/i.test(m)) return 'O banco recusou o acesso (permissão). Confira se o seu usuário está ativo em public.users.';
  if (/invalid api key|apikey|JWT/i.test(m)) return 'A chave do Supabase no .env.local não confere com o projeto. Confira VITE_SUPABASE_URL e VITE_SUPABASE_ANON_KEY e reinicie o npm run dev.';
  if (/fetch|network|Failed to/i.test(m)) return 'Não conseguimos falar com o Supabase. Confira a internet e a VITE_SUPABASE_URL do .env.local.';
  return `Não conseguimos entrar: ${e?.message || 'erro desconhecido'}`;
}

export function useSessao() {
  const [estado, setEstado] = useState(() => ({
    // Deploy com URL do Supabase quebrada: não cai no modo local calado.
    pronta: !supabasePronto && !supabaseErroConfig,
    carregando: supabasePronto,
    modo: 'local',
    erro: supabaseErroConfig,
  }));

  async function conectarCom(perfil) {
    if (!perfil?.org_id) {
      throw new Error('Seu usuário ainda não está ligado a uma organização.');
    }
    aplicarPerfil(perfil);
    await store.conectar(perfil.org_id);
    setEstado({ pronta: true, carregando: false, modo: 'remoto', erro: '', email: perfil.email });
  }

  useEffect(() => {
    if (!supabasePronto) return;
    perfilAtual()
      .then((p) => (p ? conectarCom(p) : setEstado((s) => ({ ...s, carregando: false }))))
      .catch(() => setEstado((s) => ({ ...s, carregando: false })));
  }, []);

  return {
    ...estado,
    supabase: supabasePronto,
    async entrar(email, senha) {
      setEstado((s) => ({ ...s, carregando: true, erro: '' }));
      try {
        await entrar(email, senha);
        await conectarCom(await perfilAtual());
      } catch (e) {
        console.error('[entrada]', e);
        setEstado((s) => ({ ...s, carregando: false, erro: motivoDoErro(e) }));
      }
    },
    usarLocal() {
      setEstado({ pronta: true, carregando: false, modo: 'local', erro: '' });
    },
    async sair() {
      encerrarSessao('saiu');
      await sair();
      store.desconectar();
      setEstado({ pronta: false, carregando: false, modo: 'local', erro: '' });
    },
  };
}

export default function Entrada({ sessao }) {
  const [email, setEmail] = useState('');
  const [senha, setSenha] = useState('');

  function enviar(e) {
    e.preventDefault();
    if (!email.trim() || !senha) return;
    sessao.entrar(email.trim(), senha);
  }

  return (
    <main className="app-shell">
      <div className="scanlines" aria-hidden="true" />
      <form className="nc-entrada" onSubmit={enviar}>
        <NcPanel>
          <NcScreenTitle Icon={LogIn} tone="blue" title="Entrar no AstraBytes" subtitle="Use a mesma conta do Command Center." />
          {sessao.carregando ? (
            <p>Abrindo sua sessão…</p>
          ) : (
            <>
              <NcEmail label="Qual é o seu e-mail?" ajuda="O mesmo que você usa no AstraBytes." value={email} onChange={setEmail} autoFocus />
              <NcTexto label="E a senha?" type="password" Icon={KeyRound} value={senha} onChange={setSenha} />
              {sessao.erro && <p className="nc-entrada-erro" role="alert">{sessao.erro}</p>}
              {!supabaseErroConfig && <NcButton variant="solid" Icon={LogIn} type="submit">Entrar</NcButton>}
              {/* Modo local só no próprio PC: no painel publicado, sempre com login. */}
              {ehMaquinaLocal && !supabaseErroConfig && <NcButton variant="quiet" Icon={Laptop} onClick={sessao.usarLocal}>Usar só neste computador</NcButton>}
            </>
          )}
        </NcPanel>
      </form>
    </main>
  );
}

