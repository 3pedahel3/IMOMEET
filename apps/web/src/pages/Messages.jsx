import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../api.js';
import { Empty, ErrorBox, Loading, PayButton, ReportButton } from '../components.jsx';
import { fcfa, time } from '../format.js';

const CONTEXT_PATH = { listing: (id) => `/annonces/${id}`, product: () => '/materiaux', service: () => '/artisans' };

function Chat({ id }) {
  const [conv, setConv] = useState(null);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState(null);
  const [warn, setWarn] = useState(false);
  const lastId = useRef(0);
  const body = useRef(null);

  useEffect(() => {
    let alive = true;
    lastId.current = 0;
    setMessages([]);
    setConv(null);
    const poll = async () => {
      try {
        const d = await api(`/conversations/${id}?after=${lastId.current}`);
        if (!alive) return;
        setConv(d.conversation);
        if (d.messages.length) {
          lastId.current = d.messages[d.messages.length - 1].id;
          setMessages((m) => [...m, ...d.messages]);
        }
      } catch (e) {
        if (alive) setError(e);
      }
    };
    poll();
    const t = setInterval(poll, 4000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [id]);

  useEffect(() => {
    if (body.current) body.current.scrollTop = body.current.scrollHeight;
  }, [messages.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    try {
      const m = await api(`/conversations/${id}/messages`, { method: 'POST', body: { body: text } });
      setWarn(m.masked);
      lastId.current = Math.max(lastId.current, m.id);
      setMessages((list) => [...list, m]);
      setText('');
    } catch (err) {
      setError(err);
    }
  };

  if (!conv) return error ? <ErrorBox error={error} /> : <Loading />;
  const ctxLink = CONTEXT_PATH[conv.context.type]?.(conv.context.id);

  return (
    <div className="chat">
      <div className="chat-head">
        <div>
          <b>{conv.other.pseudo}</b>
          <div className="muted small">À propos de : {ctxLink ? <Link to={ctxLink}>{conv.context.title}</Link> : conv.context.title}</div>
        </div>
        {conv.my_role === 'demandeur' && !conv.contact_unlocked && conv.context.contact_fee && (
          <PayButton className="btn btn-accent btn-sm" body={{ purpose: 'contact_unlock', context_type: conv.context.type, context_id: conv.context.id }}>
            Débloquer le contact ({fcfa(conv.context.contact_fee)})
          </PayButton>
        )}
        {conv.contact_unlocked && <span className="badge static badge-green">Contact débloqué</span>}
        <ReportButton type="conversation" id={conv.id} />
      </div>
      <div className="chat-body" ref={body}>
        <div className="system">Conversation anonyme : les numéros, emails et liens WhatsApp sont masqués automatiquement jusqu'au déblocage du contact.</div>
        {messages.map((m) => (
          <div key={m.id} className={m.is_system ? 'system' : m.mine ? 'bubble mine' : 'bubble'}>
            {m.body}
            {!m.is_system && <time>{time(m.created_at)}{m.mine && m.read ? ' · lu' : ''}</time>}
          </div>
        ))}
      </div>
      {warn && <div className="alert warn small">Des coordonnées ont été masquées dans votre message. Pour échanger vos contacts, utilisez le déblocage sécurisé.</div>}
      <form className="chat-input" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Votre message…" />
        <button className="btn btn-primary">Envoyer</button>
      </form>
      <ErrorBox error={error} />
    </div>
  );
}

export default function Messages() {
  const { id } = useParams();
  const [list, setList] = useState(null);

  useEffect(() => {
    const load = () => api('/conversations').then(setList).catch(() => {});
    load();
    const t = setInterval(load, 10000);
    return () => clearInterval(t);
  }, [id]);

  return (
    <div className="container section messages">
      <aside className={id ? 'conv-list hide-mobile' : 'conv-list'}>
        <h2>Messages</h2>
        {!list ? <Loading /> : list.length === 0 ? <Empty>Aucune conversation. Contactez un annonceur depuis une annonce.</Empty> : list.map((c) => (
          <Link key={c.id} to={`/messages/${c.id}`} className={String(c.id) === id ? 'conv active' : 'conv'}>
            <div className="conv-top"><b>{c.other.pseudo}</b>{c.unread > 0 && <span className="dot">{c.unread}</span>}</div>
            <div className="muted small ellipsis">{c.context.title}</div>
            <div className="small ellipsis">{c.last_message?.body}</div>
          </Link>
        ))}
      </aside>
      <section className={id ? 'conv-pane' : 'conv-pane hide-mobile'}>
        {id ? <><Link to="/messages" className="only-mobile">← Conversations</Link><Chat id={id} /></> : <Empty>Sélectionnez une conversation.</Empty>}
      </section>
    </div>
  );
}
