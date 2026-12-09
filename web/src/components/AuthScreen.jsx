import { useEffect, useState } from 'react';
import * as api from '../api.js';

// Set once someone signs in on this browser, so a returning visitor lands on the
// sign-in form instead of create account. /?login always asks to sign in.
const SIGNED_IN_BEFORE = 'outcomes.signedInBefore';
const wantsLogin = () =>
  new URLSearchParams(window.location.search).has('login') || Boolean(localStorage.getItem(SIGNED_IN_BEFORE));

// Puts ?login in the address bar on the sign-in form and takes it out on create
// account, so either can be linked to and the back button doesn't jump between them.
function showModeInUrl(mode) {
  const params = new URLSearchParams(window.location.search);
  params.delete('login');
  const rest = params.toString();
  const search = [mode === 'login' ? 'login' : '', rest].filter(Boolean).join('&');
  window.history.replaceState(null, '', `${window.location.pathname}${search ? `?${search}` : ''}`);
}

// The three layers of an account's map and the evidence under them, as the homepage explains them.
const LAYERS = [
  { kind: 'impact', name: 'Impacts', text: 'The business results you need: revenue up, costs down.' },
  {
    kind: 'outcome',
    name: 'Outcomes',
    text: 'The results your customers want to see, in words they would recognize.',
  },
  { kind: 'project', name: 'Projects', text: 'What your team builds to make those outcomes happen.' },
];

const QUESTIONS = [
  'Which business goals have nothing working toward them?',
  'Which outcomes are assumptions, with no customer evidence behind them?',
  'Which projects don’t move any outcome at all?',
  'Where is our effort really going?',
];

function Pitch() {
  return (
    <section className="auth-pitch" aria-labelledby="auth-pitch-title">
      <h2 className="auth-pitch-title" id="auth-pitch-title">
        Every project traced to a customer result. Every customer result traced to the business.
      </h2>
      <p className="auth-pitch-lead">
        Most roadmaps are a list of things to build, with a gap between the business goals at the top and the
        backlog at the bottom. Outcomes fills that gap with the customer.
      </p>
      <ol className="auth-layers">
        {LAYERS.map((layer) => (
          <li key={layer.kind} style={{ '--entity': `var(--${layer.kind})` }}>
            <strong>{layer.name}</strong>
            <span>{layer.text}</span>
          </li>
        ))}
        <li className="auth-layer-evidence">
          <strong>Insights</strong>
          <span>
            The evidence under it all: one observation with a source you can check, like “11 of 14 interviewed
            admins abandoned setup at the SSO step.”
          </span>
        </li>
      </ol>
      <h3>See what usually takes a quarter to find out</h3>
      <ul className="auth-questions">
        {QUESTIONS.map((question) => (
          <li key={question}>{question}</li>
        ))}
      </ul>
      <h3>Evidence that collects itself</h3>
      <p>
        An AI insight collector reads call transcripts, support tickets, Jira, spreadsheets and public reviews,
        pulls out what customers said in their own words, and suggests the outcomes and projects each insight
        supports. Nothing counts as evidence until a person approves it.
      </p>
      <h3>Ready for your agents</h3>
      <p>Connect Claude or any agent over MCP, so it can ask what a project is for and what evidence backs it.</p>
    </section>
  );
}

// Sign in, create a new account, (with an invite token) join an existing one,
// or (with a reset token) choose a new password. Without a link it is the homepage:
// what Outcomes is beside the create account form, with a way to sign in instead.
export default function AuthScreen({ inviteToken, resetToken, onSignedIn }) {
  const [mode, setMode] = useState(() => (wantsLogin() ? 'login' : 'signup'));
  const [invite, setInvite] = useState(null);
  const [reset, setReset] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [accountName, setAccountName] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!inviteToken) return;
    api
      .getInvite(inviteToken)
      .then(setInvite)
      .catch((err) => setError(err.message));
  }, [inviteToken]);

  useEffect(() => {
    if (!resetToken) return;
    api
      .getPasswordReset(resetToken)
      .then(setReset)
      .catch((err) => setError(err.message));
  }, [resetToken]);

  async function submit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let session;
      if (resetToken && reset) session = await api.resetPassword(resetToken, password);
      else if (inviteToken && invite) session = await api.acceptInvite(inviteToken, password);
      else if (mode === 'signup') session = await api.signup({ email, password, accountName });
      else session = await api.login(email, password);
      localStorage.setItem(SIGNED_IN_BEFORE, '1');
      onSignedIn(session);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  const resetting = Boolean(resetToken && reset);
  const joining = !resetToken && Boolean(inviteToken && invite);
  const linkToken = resetToken || inviteToken;
  const linkLoaded = resetToken ? reset : invite;
  const newPassword = resetting || joining || mode === 'signup';
  const title = resetting
    ? 'Choose a new password'
    : joining
      ? `Join ${invite.account_name}`
      : mode === 'signup'
        ? 'Create an account'
        : 'Sign in';
  // What this form is for, in Dashlane's data-form-type vocabulary (other password
  // managers go by the name and autocomplete attributes below).
  const formType = resetting ? 'change_password' : newPassword ? 'register' : 'login';
  const homepage = !linkToken;

  function switchMode(next) {
    setMode(next);
    setError(null);
    showModeInUrl(next);
  }

  // A real link, so it can be opened in a new tab or copied, that switches in place when clicked.
  const modeLink = (next, label) => (
    <a
      href={next === 'login' ? '?login' : window.location.pathname}
      data-form-type="other"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        switchMode(next);
      }}
    >
      {label}
    </a>
  );

  // Keyed so switching between sign in and create account gives a new form:
  // password managers classify a form when it appears, and ignore later changes.
  const form = (
    <form key={formType} className="card" data-form-type={formType} onSubmit={submit}>
      {joining && invite.account_logo && <img className="auth-account-logo" src={invite.account_logo} alt="" />}
      <h2>{title}</h2>
      {error && <p className="error banner">{error}</p>}
      {resetting || joining ? (
        <>
          <p className="empty">Choose a password for {(reset || invite).email}.</p>
          {/* Not shown, but tells the password manager which login to save this password under. */}
          <input
            hidden
            readOnly
            type="email"
            name="email"
            autoComplete="username"
            data-form-type="email"
            value={(reset || invite).email}
          />
        </>
      ) : (
        <>
          {mode === 'signup' && (
            <label>
              Account name
              <input
                id="account-name"
                name="organization"
                autoComplete="organization"
                data-form-type="company"
                value={accountName}
                onChange={(e) => setAccountName(e.target.value)}
                required
              />
            </label>
          )}
          <label>
            Email
            <input
              id="email"
              type="email"
              name="email"
              autoComplete="username"
              data-form-type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </label>
        </>
      )}
      <label>
        {resetting ? 'New password' : 'Password'}
        <input
          id="password"
          type="password"
          name="password"
          data-form-type={newPassword ? 'password,new' : 'password'}
          autoComplete={newPassword ? 'new-password' : 'current-password'}
          minLength={newPassword ? 8 : undefined}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          required
        />
      </label>
      <div className="inline-form">
        <button type="submit" data-form-type={`action,${formType}`} disabled={busy || (linkToken && !linkLoaded)}>
          {resetting ? 'Set password' : joining ? 'Join' : mode === 'signup' ? 'Create account' : 'Sign in'}
        </button>
      </div>
      {homepage && (
        <p className="auth-switch">
          {mode === 'login' ? (
            <>New to Outcomes? {modeLink('signup', 'Create an account')}</>
          ) : (
            <>Already have an account? {modeLink('login', 'Sign in')}</>
          )}
        </p>
      )}
      {mode === 'login' && homepage && (
        <p className="empty">Forgot your password? Ask an admin on your account for a reset link.</p>
      )}
    </form>
  );

  if (!homepage) {
    return (
      <div className="app auth">
        <header>
          <h1>Outcomes</h1>
        </header>
        {form}
      </div>
    );
  }

  return (
    <div className="app auth-home">
      <header>
        <h1>Outcomes</h1>
        <p className="auth-header-switch">
          {mode === 'login' ? modeLink('signup', 'Create an account') : <>Have an account? {modeLink('login', 'Sign in')}</>}
        </p>
      </header>
      <div className="auth-split">
        <Pitch />
        <div className="auth-form-column">
          {form}
        </div>
      </div>
    </div>
  );
}
