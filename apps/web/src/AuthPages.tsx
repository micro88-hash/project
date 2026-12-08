import { useId, useState, type HTMLInputTypeAttribute, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { getApiErrorMessage, loginAccount, registerAccount } from "./auth-api";
import "./auth.css";

const loginSchema = z.object({
  usernameOrEmail: z.string().trim().min(1, "Enter your username or email.")
    .max(254, "Username or email must be 254 characters or fewer."),
  password: z.string().min(1, "Enter your password.")
    .max(128, "Password must be 128 characters or fewer."),
});

const signupSchema = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(100, "Name must be 100 characters or fewer."),
  username: z.string().trim().min(3, "Username must be at least 3 characters.")
    .max(30, "Username must be 30 characters or fewer.")
    .regex(/^[a-zA-Z0-9._-]+$/, "Use letters, numbers, dots, underscores, or hyphens."),
  email: z.string().trim().email("Enter a valid email address."),
  phoneNumber: z.string().trim().min(7, "Enter a valid phone number.")
    .max(24, "Phone number must be 24 characters or fewer.")
    .regex(/^[+()0-9.\s-]+$/, "Enter a valid phone number."),
  password: z.string().min(8, "Password must be at least 8 characters.")
    .max(128, "Password must be 128 characters or fewer."),
  passwordConfirmation: z.string().min(1, "Confirm your password."),
}).refine((value) => value.password === value.passwordConfirmation, {
  message: "Passwords do not match.",
  path: ["passwordConfirmation"],
});

const forgotPasswordSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
});

export function Login() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
  });

  const submit = handleSubmit(async (values) => {
    setNotice("");
    try {
      const result = await loginAccount(values);
      navigate(result.requiresOnboarding ? "/start" : "/dashboard", { replace: true });
    } catch (error) {
      setNoticeIsError(true);
      setNotice(getApiErrorMessage(error));
    }
  });

  return (
    <AuthLayout>
      <section className="auth-card" aria-labelledby="login-title">
        <p className="auth-eyebrow">WELCOME BACK</p>
        <h1 id="login-title">Log in to Lola Speak</h1>
        <p className="auth-description">Continue your English-learning journey.</p>
        <form className="auth-form" noValidate onSubmit={submit}>
          <AuthField
            label="Username or email"
            registration={register("usernameOrEmail")}
            error={errors.usernameOrEmail?.message}
            autoComplete="username"
            placeholder="Your username or email"
          />
          <AuthField
            label="Password"
            registration={register("password")}
            error={errors.password?.message}
            type="password"
            autoComplete="current-password"
            placeholder="Enter your password"
            labelAction={<Link to="/forgot-password">Forgot password?</Link>}
          />
          <SubmitButton disabled={isSubmitting}>{isSubmitting ? "Logging in..." : "Log In"}</SubmitButton>
          <FormNotice isError={noticeIsError}>{notice}</FormNotice>
        </form>
        <p className="auth-switch">Don't have an account? <Link to="/register">Sign Up</Link></p>
      </section>
    </AuthLayout>
  );
}

export function Register() {
  const navigate = useNavigate();
  const [notice, setNotice] = useState("");
  const [noticeIsError, setNoticeIsError] = useState(false);
  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<z.infer<typeof signupSchema>>({
    resolver: zodResolver(signupSchema),
  });

  const submit = handleSubmit(async (values) => {
    setNotice("");
    const account = {
      name: values.name,
      username: values.username,
      email: values.email,
      phoneNumber: values.phoneNumber,
      password: values.password,
    };
    try {
      const result = await registerAccount(account);
      navigate(result.requiresOnboarding ? "/start" : "/dashboard", { replace: true });
    } catch (error) {
      setNoticeIsError(true);
      setNotice(getApiErrorMessage(error));
    }
  });

  return (
    <AuthLayout>
      <section className="auth-card auth-card-wide" aria-labelledby="register-title">
        <p className="auth-eyebrow">JOIN LOLA SPEAK</p>
        <h1 id="register-title">Create your account</h1>
        <p className="auth-description">A few details to get your learning started.</p>
        <form className="auth-form" noValidate onSubmit={submit}>
          <div className="auth-fields-grid">
            <AuthField label="Name" registration={register("name")} error={errors.name?.message} autoComplete="name" placeholder="Your name" />
            <AuthField label="Username" registration={register("username")} error={errors.username?.message} autoComplete="username" placeholder="Choose a username" />
            <AuthField label="Email" registration={register("email")} error={errors.email?.message} type="email" autoComplete="email" placeholder="you@example.com" />
            <AuthField label="Phone number" registration={register("phoneNumber")} error={errors.phoneNumber?.message} type="tel" autoComplete="tel" placeholder="+1 555 123 4567" />
            <AuthField label="Password" registration={register("password")} error={errors.password?.message} type="password" autoComplete="new-password" placeholder="At least 8 characters" />
            <AuthField label="Confirm password" registration={register("passwordConfirmation")} error={errors.passwordConfirmation?.message} type="password" autoComplete="new-password" placeholder="Enter password again" />
          </div>
          <SubmitButton disabled={isSubmitting}>{isSubmitting ? "Creating account..." : "Sign Up"}</SubmitButton>
          <FormNotice isError={noticeIsError}>{notice}</FormNotice>
        </form>
        <p className="auth-switch">Already have an account? <Link to="/login">Log In</Link></p>
      </section>
    </AuthLayout>
  );
}

export function ForgotPassword() {
  const [notice, setNotice] = useState("");
  const { register, handleSubmit, formState: { errors } } = useForm<z.infer<typeof forgotPasswordSchema>>({
    resolver: zodResolver(forgotPasswordSchema),
  });

  return (
    <AuthLayout>
      <section className="auth-card" aria-labelledby="forgot-title">
        <p className="auth-eyebrow">ACCOUNT RECOVERY</p>
        <h1 id="forgot-title">Forgot your password?</h1>
        <p className="auth-description">Enter your email address to continue with password recovery.</p>
        <form className="auth-form" noValidate onSubmit={handleSubmit(() => setNotice("Password recovery is not connected yet. No email was sent."))}>
          <AuthField label="Email" registration={register("email")} error={errors.email?.message} type="email" autoComplete="email" placeholder="you@example.com" />
          <SubmitButton>Continue</SubmitButton>
          <FormNotice>{notice}</FormNotice>
        </form>
        <p className="auth-switch"><Link to="/login">Back to Log In</Link></p>
      </section>
    </AuthLayout>
  );
}

function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth-page">
      <header className="auth-header">
        <Link className="auth-brand" to="/">
          <img src="/assets/lolaspeak/logo-icon.webp" alt="" />
          <span>Lola Speak</span>
        </Link>
        <Link className="auth-home-link" to="/">Back to home</Link>
      </header>
      <main className="auth-main">{children}</main>
      <footer className="auth-footer">© 2026 Lola Speak</footer>
    </div>
  );
}

type AuthFieldProps = {
  label: string;
  registration: UseFormRegisterReturn;
  error?: string;
  type?: HTMLInputTypeAttribute;
  autoComplete?: string;
  placeholder?: string;
  labelAction?: ReactNode;
};

function AuthField({ label, registration, error, type = "text", autoComplete, placeholder, labelAction }: AuthFieldProps) {
  const id = useId();
  const errorId = `${id}-error`;

  return (
    <div className="auth-field">
      <div className="auth-field-label-row">
        <label htmlFor={id}>{label}</label>
        {labelAction}
      </div>
      <input
        {...registration}
        id={id}
        type={type}
        autoComplete={autoComplete}
        placeholder={placeholder}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <p className="auth-field-error" id={errorId}>{error}</p>}
    </div>
  );
}

function SubmitButton({ children, disabled = false }: { children: ReactNode; disabled?: boolean }) {
  return <button className="auth-submit" type="submit" disabled={disabled}>{children}</button>;
}

function FormNotice({ children, isError = false }: { children: ReactNode; isError?: boolean }) {
  return <p className={`auth-notice${isError ? " auth-notice-error" : ""}`} aria-live={isError ? "assertive" : "polite"}>{children}</p>;
}

