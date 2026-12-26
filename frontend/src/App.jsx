import { useEffect, useRef, useState } from "react";
import "./App.css";

/* ------------------------------------------------------------------ */
/* Config (Vite). Add to .env:                                         */
/*   VITE_API_URL=http://localhost:8082/api/auth                       */
/*   VITE_GOOGLE_CLIENT_ID=<your Google OAuth web client id>           */
/* ------------------------------------------------------------------ */
const API = import.meta.env.VITE_API_URL || "http://localhost:8082/api/auth";
const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
const OTP_LENGTH = 6;
const RESEND_SECONDS = 60; // must match the backend cooldown

/*
  Backend endpoints this UI expects (POST, JSON, response { success, message, data }):
    /login            { email, password }                  -> data.token
    /register         { firstName, lastName, email, password }
    /verify-otp       { email, otp, purpose: "register" }
    /resend-otp       { email, purpose: "register" | "reset" }
    /forgot-password  { email }
    /reset-password   { email, otp, newPassword }
    /google           { accessToken }                      -> data.token
*/

const emailValid = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);

const maskEmail = (email) => {
  const [name = "", domain = ""] = email.split("@");
  return `${name.slice(0, 1)}${"•".repeat(Math.max(name.length - 1, 2))}@${domain}`;
};

const passwordScore = (pw) => {
  let score = 0;
  if (pw.length >= 8) score++;
  if (pw.length >= 12) score++;
  if (/[a-z]/.test(pw) && /[A-Z]/.test(pw)) score++;
  if (/\d/.test(pw) && /[^A-Za-z0-9]/.test(pw)) score++;
  return score;
};
const STRENGTH_LABELS = ["Too short", "Weak", "Fair", "Good", "Strong"];

async function post(path, body) {
  let response;
  try {
    response = await fetch(API + path, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error("Can't reach the server. Check your connection and that the backend is running.");
  }
  let data = null;
  try {
    data = await response.json();
  } catch {
    /* non-JSON response */
  }
  if (!response.ok || !data?.success) {
    throw new Error(data?.message || "Something went wrong. Please try again.");
  }
  return data;
}

/* ------------------------------ UI parts ------------------------------ */

function Logo({ size = 34 }) {
  return (
      <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
        <rect width="32" height="32" rx="8" fill="#fff" />
        <circle cx="19.5" cy="16" r="7" fill="none" stroke="#000" strokeWidth="2" />
        <circle cx="12.5" cy="16" r="7" fill="#000" />
      </svg>
  );
}

function Field({ id, label, error, hint, children }) {
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(" ");
  return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        {children({ "aria-invalid": !!error, "aria-describedby": describedBy || undefined })}
        {hint && !error && (
            <p id={`${id}-hint`} className="hint">
              {hint}
            </p>
        )}
        {error && (
            <p id={`${id}-error`} className="field-error">
              {error}
            </p>
        )}
      </div>
  );
}

function PasswordInput({ id, name, value, onChange, onBlur, autoComplete, placeholder, aria }) {
  const [visible, setVisible] = useState(false);
  const [caps, setCaps] = useState(false);
  const checkCaps = (e) => setCaps(e.getModifierState?.("CapsLock") ?? false);
  return (
      <>
        <div className="password-wrap">
          <input
              id={id}
              name={name}
              type={visible ? "text" : "password"}
              value={value}
              onChange={onChange}
              onBlur={(e) => { setCaps(false); onBlur?.(e); }}
              onKeyUp={checkCaps}
              onKeyDown={checkCaps}
              autoComplete={autoComplete}
              placeholder={placeholder}
              {...aria}
          />
          <button
              type="button"
              className="toggle"
              onClick={() => setVisible((v) => !v)}
              aria-pressed={visible}
              aria-label={visible ? "Hide password" : "Show password"}
          >
            {visible ? "Hide" : "Show"}
          </button>
        </div>
        {caps && <p className="caps" role="status">Caps Lock is on</p>}
      </>
  );
}

function StrengthMeter({ password }) {
  if (!password) return null;
  const score = passwordScore(password);
  return (
      <div className="strength" aria-live="polite">
        <div className="strength-bars" aria-hidden="true">
          {[1, 2, 3, 4].map((n) => (
              <span key={n} className={n <= score ? "on" : ""} />
          ))}
        </div>
        <span className="strength-label">Password strength: {STRENGTH_LABELS[score]}</span>
      </div>
  );
}

function OtpInput({ value, onChange, disabled, hasError }) {
  const refs = useRef([]);
  const digits = Array.from({ length: OTP_LENGTH }, (_, i) => value[i] || "");

  const setAt = (index, digit) => {
    const next = digits.slice();
    next[index] = digit;
    onChange(next.join(""));
  };

  const handleChange = (index, e) => {
    const digit = e.target.value.replace(/\D/g, "").slice(-1);
    setAt(index, digit);
    if (digit && index < OTP_LENGTH - 1) refs.current[index + 1]?.focus();
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !digits[index] && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowLeft" && index > 0) {
      refs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < OTP_LENGTH - 1) {
      refs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, OTP_LENGTH);
    if (!pasted) return;
    e.preventDefault();
    onChange(pasted);
    refs.current[Math.min(pasted.length, OTP_LENGTH - 1)]?.focus();
  };

  return (
      <div className="otp" role="group" aria-label="Verification code" onPaste={handlePaste}>
        {digits.map((digit, i) => (
            <input
                key={i}
                ref={(el) => (refs.current[i] = el)}
                className={hasError ? "invalid" : ""}
                type="text"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={1}
                value={digit}
                disabled={disabled}
                autoComplete={i === 0 ? "one-time-code" : "off"}
                aria-label={`Digit ${i + 1} of ${OTP_LENGTH}`}
                onChange={(e) => handleChange(i, e)}
                onKeyDown={(e) => handleKeyDown(i, e)}
                onFocus={(e) => e.target.select()}
            />
        ))}
      </div>
  );
}

function GoogleButton({ onClick, disabled, label }) {
  return (
      <button type="button" className="btn btn-google" onClick={onClick} disabled={disabled}>
        <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
          <path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.6 17.7 9.5 24 9.5z" />
          <path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z" />
          <path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z" />
          <path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.1-13.5-9.8l-7.9 6.1C6.5 42.6 14.6 48 24 48z" />
        </svg>
        {label}
      </button>
  );
}

function BrandPanel() {
  return (
      <aside className="brand-panel">
        <div className="brand">
          <Logo />
          <span className="wordmark">Doppel</span>
        </div>

        <div className="brand-body">
          <svg className="graph" viewBox="0 0 330 230" aria-hidden="true">
            <g className="ghost" transform="translate(16 12)">
              <line x1="60" y1="45" x2="150" y2="110" />
              <line x1="60" y1="175" x2="150" y2="110" />
              <line x1="150" y1="110" x2="250" y2="55" />
              <line x1="150" y1="110" x2="260" y2="165" />
              <line x1="250" y1="55" x2="292" y2="112" />
              <line x1="60" y1="45" x2="60" y2="175" />
              <circle cx="60" cy="45" r="9" />
              <circle cx="60" cy="175" r="9" />
              <circle cx="292" cy="112" r="9" />
              <circle cx="250" cy="55" r="9" />
              <circle cx="260" cy="165" r="9" />
              <circle cx="150" cy="110" r="13" />
            </g>
            <g className="edges">
              <line x1="60" y1="45" x2="150" y2="110" />
              <line x1="60" y1="175" x2="150" y2="110" />
              <line x1="150" y1="110" x2="250" y2="55" className="hot" />
              <line x1="150" y1="110" x2="260" y2="165" className="hot" />
              <line x1="250" y1="55" x2="292" y2="112" />
              <line x1="60" y1="45" x2="60" y2="175" />
            </g>
            <g className="nodes">
              <circle cx="60" cy="45" r="9" />
              <circle cx="60" cy="175" r="9" />
              <circle cx="292" cy="112" r="9" />
              <circle cx="250" cy="55" r="9" className="affected" />
              <circle cx="260" cy="165" r="9" className="affected" />
              <circle cx="150" cy="110" r="13" className="changed" />
            </g>
          </svg>

          <h1>A live twin of your codebase.</h1>
          <p className="lede">
            Doppel keeps a synchronized copy of your Java architecture, so you can see what a change will reach, and why.
          </p>
          <ul>
            <li>A copy that updates with every commit</li>
            <li>Rewind to any version and compare</li>
            <li>Every warning comes with its reason</li>
          </ul>
        </div>

        <p className="brand-footer">Built for Java teams</p>
      </aside>
  );
}

/* -------------------------------- App --------------------------------- */

const TITLES = {
  login: ["Welcome back", "Sign in to pick up where you left off."],
  register: ["Create your account", "Free to start. Takes under a minute."],
  verify: ["Verify your email", null],
  forgot: ["Reset your password", "Enter your email and we'll send you a 6-digit code."],
  reset: ["Choose a new password", null],
  done: ["You're signed in", "Your session is active."],
};

const emptyForm = { firstName: "", lastName: "", email: "", password: "", confirmPassword: "" };

function App({ onAuthenticated }) {
  const [view, setView] = useState("login");
  const [form, setForm] = useState(emptyForm);
  const [otp, setOtp] = useState("");
  const [touched, setTouched] = useState({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null); // { type: "error" | "success", text }
  const [resendIn, setResendIn] = useState(0);
  const headingRef = useRef(null);

  /* Move focus to the heading whenever the screen changes (screen readers + keyboard users). */
  useEffect(() => {
    headingRef.current?.focus();
  }, [view]);

  /* Resend countdown. */
  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  /* Load Google Identity Services once. */
  useEffect(() => {
    if (!GOOGLE_CLIENT_ID || document.getElementById("gsi-script")) return;
    const script = document.createElement("script");
    script.id = "gsi-script";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    document.head.appendChild(script);
  }, []);

  const go = (nextView, nextNotice = null) => {
    setView(nextView);
    setNotice(nextNotice);
    setTouched({});
    setSubmitted(false);
    setOtp("");
  };

  const handleChange = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
  const handleBlur = (e) => setTouched((t) => ({ ...t, [e.target.name]: true }));

  /* ---------------------------- validation ---------------------------- */
  const errors = {};
  const needsEmail = ["login", "register", "forgot"].includes(view);
  if (needsEmail) {
    if (!form.email) errors.email = "Enter your email address.";
    else if (!emailValid(form.email)) errors.email = "Enter a valid email, like name@company.com.";
  }
  if (view === "login" && !form.password) errors.password = "Enter your password.";
  if (view === "register") {
    if (!form.firstName.trim()) errors.firstName = "Enter your first name.";
    if (!form.lastName.trim()) errors.lastName = "Enter your last name.";
  }
  if (view === "register" || view === "reset") {
    if (form.password.length < 8) errors.password = "Use at least 8 characters.";
    if (form.confirmPassword !== form.password) errors.confirmPassword = "Passwords don't match.";
  }
  const show = (name) => (touched[name] || submitted) && errors[name];
  const otpComplete = otp.length === OTP_LENGTH;

  /* ----------------------------- actions ----------------------------- */
  const run = async (task) => {
    setLoading(true);
    setNotice(null);
    try {
      await task();
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setLoading(false);
    }
  };

  const finishSignIn = (token) => {
    localStorage.setItem("token", token);
    onAuthenticated?.(token);
    go("done");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    setSubmitted(true);

    if (view === "verify" || view === "reset") {
      if (!otpComplete) {
        setNotice({ type: "error", text: `Enter all ${OTP_LENGTH} digits of the code.` });
        return;
      }
    }
    if (Object.keys(errors).length > 0) return;

    run(async () => {
      if (view === "login") {
        let res;
        try {
          res = await post("/login", { email: form.email, password: form.password });
        } catch (err) {
          if (!/verify your email/i.test(err.message)) throw err;
          // Unverified account: send a fresh code (may be on cooldown) and open the OTP screen.
          const sent = await post("/resend-otp", { email: form.email }).then(() => true, () => false);
          setResendIn(RESEND_SECONDS);
          go("verify", {
            type: "success",
            text: sent
                ? `We sent a new code to ${maskEmail(form.email)}.`
                : "Your email isn't verified yet. Enter your latest code, or resend it shortly.",
          });
          return;
        }
        finishSignIn(res.data.token);
      } else if (view === "register") {
        await post("/register", {
          firstName: form.firstName.trim(),
          lastName: form.lastName.trim(),
          email: form.email,
          password: form.password,
        });
        setResendIn(RESEND_SECONDS);
        go("verify", { type: "success", text: `We sent a code to ${maskEmail(form.email)}.` });
      } else if (view === "verify") {
        await post("/verify-otp", { email: form.email, otp, purpose: "register" });
        setForm((f) => ({ ...emptyForm, email: f.email }));
        go("login", { type: "success", text: "Email verified. You can sign in now." });
      } else if (view === "forgot") {
        await post("/forgot-password", { email: form.email });
        setResendIn(RESEND_SECONDS);
        go("reset", { type: "success", text: `We sent a code to ${maskEmail(form.email)}.` });
      } else if (view === "reset") {
        await post("/reset-password", { email: form.email, otp, newPassword: form.password });
        setForm((f) => ({ ...emptyForm, email: f.email }));
        go("login", { type: "success", text: "Password updated. Sign in with your new password." });
      }
    });
  };

  const handleResend = () =>
      run(async () => {
        await post("/resend-otp", { email: form.email, purpose: view === "verify" ? "register" : "reset" });
        setResendIn(RESEND_SECONDS);
        setOtp("");
        setNotice({ type: "success", text: `A new code was sent to ${maskEmail(form.email)}.` });
      });

  const handleGoogle = () => {
    if (!GOOGLE_CLIENT_ID) {
      setNotice({ type: "error", text: "Google sign-in isn't set up yet. Add VITE_GOOGLE_CLIENT_ID to enable it." });
      return;
    }
    if (!window.google?.accounts?.oauth2) {
      setNotice({ type: "error", text: "Google is still loading. Try again in a moment." });
      return;
    }
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: GOOGLE_CLIENT_ID,
      scope: "openid email profile",
      callback: (response) => {
        if (response.error || !response.access_token) {
          setNotice({ type: "error", text: "Google sign-in was cancelled or failed. Try again." });
          return;
        }
        run(async () => {
          const res = await post("/google", { accessToken: response.access_token });
          finishSignIn(res.data.token);
        });
      },
    });
    client.requestAccessToken();
  };

  /* ------------------------------ render ------------------------------ */
  const [title, baseSubtitle] = TITLES[view];
  const subtitle =
      view === "verify" || view === "reset"
          ? `Enter the ${OTP_LENGTH}-digit code sent to ${maskEmail(form.email)}.`
          : baseSubtitle;

  const submitLabel = {
    login: "Sign in",
    register: "Create account",
    verify: "Verify email",
    forgot: "Send code",
    reset: "Update password",
  }[view];

  const showSocial = view === "login" || view === "register";
  const showOtp = view === "verify" || view === "reset";

  return (
      <div className="app">
        <BrandPanel />

        <main className="form-panel">
          <div className="form-box">
            <div className="mobile-brand">
              <Logo size={30} />
              <span className="wordmark">Doppel</span>
            </div>

            {(view === "verify" || view === "forgot" || view === "reset") && (
                <button type="button" className="back" onClick={() => go(view === "reset" ? "forgot" : "login")}>
                  <span aria-hidden="true">←</span> Back
                </button>
            )}

            <header className="heading">
              <h2 ref={headingRef} tabIndex={-1}>{title}</h2>
              {subtitle && <p>{subtitle}</p>}
            </header>

            {notice && (
                <div
                    className={`notice ${notice.type}`}
                    role={notice.type === "error" ? "alert" : "status"}
                >
                  {notice.text}
                </div>
            )}

            {view === "done" ? (
                <div className="done">
                  {onAuthenticated ? null : <p className="hint">You can close this page or continue to your workspace.</p>}
                  <button type="button" className="btn btn-primary" onClick={() => onAuthenticated?.(localStorage.getItem("token"))}>
                    Continue to workspace
                  </button>
                </div>
            ) : (
                <>
                  {showSocial && (
                      <>
                        <GoogleButton
                            onClick={handleGoogle}
                            disabled={loading}
                            label={view === "login" ? "Sign in with Google" : "Sign up with Google"}
                        />
                        <div className="divider"><span>or use your email</span></div>
                      </>
                  )}

                  <form onSubmit={handleSubmit} noValidate>
                    {view === "register" && (
                        <div className="row">
                          <Field id="firstName" label="First name" error={show("firstName")}>
                            {(aria) => (
                                <input id="firstName" name="firstName" value={form.firstName} onChange={handleChange}
                                       onBlur={handleBlur} autoComplete="given-name" {...aria} />
                            )}
                          </Field>
                          <Field id="lastName" label="Last name" error={show("lastName")}>
                            {(aria) => (
                                <input id="lastName" name="lastName" value={form.lastName} onChange={handleChange}
                                       onBlur={handleBlur} autoComplete="family-name" {...aria} />
                            )}
                          </Field>
                        </div>
                    )}

                    {needsEmail && (
                        <Field id="email" label="Email" error={show("email")}>
                          {(aria) => (
                              <input id="email" name="email" type="email" value={form.email} onChange={handleChange}
                                     onBlur={handleBlur} autoComplete="email" placeholder="name@company.com"
                                     inputMode="email" {...aria} />
                          )}
                        </Field>
                    )}

                    {(view === "login" || view === "register" || view === "reset") && (
                        <Field
                            id="password"
                            label={view === "reset" ? "New password" : "Password"}
                            error={show("password")}
                            hint={view !== "login" ? "Use 8 or more characters. Longer is stronger." : undefined}
                        >
                          {(aria) => (
                              <PasswordInput id="password" name="password" value={form.password} onChange={handleChange}
                                             onBlur={handleBlur} aria={aria}
                                             autoComplete={view === "login" ? "current-password" : "new-password"} />
                          )}
                        </Field>
                    )}

                    {view === "login" && (
                        <div className="inline-link">
                          <button type="button" className="link" onClick={() => go("forgot")}>Forgot password?</button>
                        </div>
                    )}

                    {(view === "register" || view === "reset") && (
                        <>
                          <StrengthMeter password={form.password} />
                          <Field id="confirmPassword" label="Confirm password" error={show("confirmPassword")}>
                            {(aria) => (
                                <PasswordInput id="confirmPassword" name="confirmPassword" value={form.confirmPassword}
                                               onChange={handleChange} onBlur={handleBlur} aria={aria}
                                               autoComplete="new-password" />
                            )}
                          </Field>
                        </>
                    )}

                    {showOtp && (
                        <div className="otp-block">
                          <OtpInput value={otp} onChange={setOtp} disabled={loading}
                                    hasError={notice?.type === "error"} />
                          <div className="resend">
                            {resendIn > 0 ? (
                                <span>Resend code in {resendIn}s</span>
                            ) : (
                                <>
                                  <span>Didn't get it?</span>
                                  <button type="button" className="link" onClick={handleResend} disabled={loading}>
                                    Resend code
                                  </button>
                                </>
                            )}
                          </div>
                        </div>
                    )}

                    <button className="btn btn-primary" type="submit" disabled={loading}>
                      {loading && <span className="spinner" aria-hidden="true" />}
                      {loading ? "Please wait…" : submitLabel}
                    </button>
                  </form>

                  {(view === "login" || view === "register") && (
                      <p className="switch">
                        {view === "login" ? "New to Doppel?" : "Already have an account?"}
                        <button type="button" className="link" onClick={() => go(view === "login" ? "register" : "login")}>
                          {view === "login" ? "Create an account" : "Sign in"}
                        </button>
                      </p>
                  )}

                  {view === "register" && (
                      <p className="legal">By creating an account you agree to the Terms of Service and Privacy Policy.</p>
                  )}
                </>
            )}
          </div>
        </main>
      </div>
  );
}

export default App;
