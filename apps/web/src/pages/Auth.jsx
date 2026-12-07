import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import { ErrorBox, Field, useMeta } from '../components.jsx';

function useNext() {
  const [params] = useSearchParams();
  const next = params.get('next');
  return next && next.startsWith('/') ? next : '/';
}

export function Login() {
  const { login } = useAuth();
  const nav = useNavigate();
  const next = useNext();
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  return (
    <div className="container section auth">
      <form className="panel form" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await login(phone, password);
          nav(next, { replace: true });
        } catch (err) {
          setError(err);
        }
      }}>
        <h1>Connexion</h1>
        <ErrorBox error={error} />
        <Field label="Téléphone"><input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="07 00 00 00 00" inputMode="tel" /></Field>
        <Field label="Mot de passe"><input required type="password" value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        <button className="btn btn-primary btn-lg">Se connecter</button>
        <p className="muted small">Pas encore de compte ? <Link to={`/inscription?next=${encodeURIComponent(next)}`}>Créer un compte</Link></p>
      </form>
    </div>
  );
}

export function Register() {
  const { register } = useAuth();
  const meta = useMeta();
  const nav = useNavigate();
  const next = useNext();
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '', role: 'particulier' });
  const [error, setError] = useState(null);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  return (
    <div className="container section auth">
      <form className="panel form" onSubmit={async (e) => {
        e.preventDefault();
        try {
          await register(f);
          nav(next, { replace: true });
        } catch (err) {
          setError(err);
        }
      }}>
        <h1>Créer un compte</h1>
        <p className="muted small">Un pseudo public vous est attribué : vos nom et numéro ne sont révélés qu'après paiement du déblocage par un intéressé.</p>
        <ErrorBox error={error} />
        <Field label="Nom complet"><input required value={f.name} onChange={set('name')} /></Field>
        <Field label="Téléphone (mobile money)"><input required value={f.phone} onChange={set('phone')} placeholder="07 00 00 00 00" inputMode="tel" /></Field>
        <Field label="Email (optionnel)"><input type="email" value={f.email} onChange={set('email')} /></Field>
        <Field label="Vous êtes"><select value={f.role} onChange={set('role')}>{meta && Object.entries(meta.user_roles).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        <Field label="Mot de passe" hint="6 caractères minimum"><input required type="password" minLength={6} value={f.password} onChange={set('password')} /></Field>
        <button className="btn btn-primary btn-lg">Créer mon compte</button>
        <p className="muted small">Déjà inscrit ? <Link to={`/connexion?next=${encodeURIComponent(next)}`}>Se connecter</Link></p>
      </form>
    </div>
  );
}
