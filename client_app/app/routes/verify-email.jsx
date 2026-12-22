
import { useEffect, useRef, useState } from "react";

import {
  MailCheck,
  ArrowLeft,
  Loader2,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Eye,
  EyeOff,
} from "lucide-react";

import {
  Link,
  Form,
  data,
  redirect,
  useActionData,
  useNavigation,
  useSearchParams,
} from "react-router";

import Brand from "../components/landing/Brand.jsx";

const API_URI = import.meta.env.VITE_API_URL;

const OTP_LENGTH = 6;
const RESEND_COOLDOWN = 60;

export function meta() {
  return [{ title: "Verify your email | NotifyX" }];
}

async function readResponse(response) {
  const contentType = response.headers.get("content-type");

  if (contentType?.includes("application/json")) {
    return await response.json();
  }

  return {};
}

export async function action({ request }) {
  const formData = await request.formData();

  const intent = formData.get("intent");
  const userId = formData.get("userId");
  const email = formData.get("email");

  if (!API_URI) {
    return data(
      { error: "Backend API URL is not configured." },
      { status: 500 }
    );
  }

  if (!userId || !email) {
    return data(
      { error: "User information is missing. Please register again." },
      { status: 400 }
    );
  }

  try {
 
    if (intent === "resend") {
      const resendRes = await fetch(
        `${API_URI}/api/v1/users/resend-otp`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ userId }),
        }
      );

      const resendData = await readResponse(resendRes);

      if (!resendRes.ok) {
        return data(
          {
            error:
              resendData.message ||
              "Unable to resend verification code.",
            intent: "resend",
            statusCode: resendRes.status,
          },
          { status: resendRes.status }
        );
      }

      return data({
        resendSuccess: true,
        intent: "resend",
      });
    }

    const otp = formData.get("otp");
    const password = formData.get("password");

    if (!otp || !/^\d{6}$/.test(otp)) {
      return data(
        { error: "Please enter a valid six-digit OTP." },
        { status: 400 }
      );
    }

    if (!password) {
      return data(
        { error: "Please enter your password to continue." },
        { status: 400 }
      );
    }

    const verifyRes = await fetch(
      `${API_URI}/api/v1/users/verify-email`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          userId,
          otp,
        }),
      }
    );

    const verifyData = await readResponse(verifyRes);

    if (!verifyRes.ok) {
      return data(
        {
          error:
            verifyData.message ||
            "Invalid or expired verification code.",
        },
        { status: verifyRes.status }
      );
    }

    const loginRes = await fetch(
      `${API_URI}/api/v1/users/login`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          password,
        }),
      }
    );

    const loginData = await readResponse(loginRes);

    if (!loginRes.ok) {
      return data(
        {
          error:
            loginData.message ||
            "Email verified successfully, but automatic login failed. Please sign in.",
          emailVerified: true,
        },
        { status: loginRes.status }
      );
    }

   
    const headers = new Headers();

    const cookies =
      typeof loginRes.headers.getSetCookie === "function"
        ? loginRes.headers.getSetCookie()
        : [loginRes.headers.get("Set-Cookie")].filter(Boolean);

    for (const cookie of cookies) {
      headers.append("Set-Cookie", cookie);
    }

    return redirect("/dashboard", { headers });
  } catch (error) {
    console.error("EMAIL VERIFICATION ERROR:", error);

    return data(
      {
        error: "Unable to connect to the backend server.",
      },
      { status: 500 }
    );
  }
}

export default function VerifyEmail() {
  const [searchParams] = useSearchParams();

  const userId = searchParams.get("userId");
  const email = searchParams.get("email");
  const source = searchParams.get("source");

  const actionData = useActionData();
  const navigation = useNavigation();

  const inputRefs = useRef([]);
  const autoSendStarted = useRef(false);

  const [otp, setOtp] = useState(Array(OTP_LENGTH).fill(""));
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [resendTimer, setResendTimer] = useState(
    RESEND_COOLDOWN
  );

  const [autoSendMessage, setAutoSendMessage] = useState(null);

  const isSubmitting = navigation.state === "submitting";

  const isResending =
    isSubmitting &&
    navigation.formData?.get("intent") === "resend";

  const isVerifying =
    isSubmitting &&
    navigation.formData?.get("intent") !== "resend";

  const otpCode = otp.join("");

  const isOtpComplete = otp.every((digit) => /^\d$/.test(digit));

  const emailInitial =
    email?.trim().charAt(0).toUpperCase() || "?";

  const error = actionData?.error;

  useEffect(() => {
    if (resendTimer <= 0) return;

    const timer = window.setTimeout(() => {
      setResendTimer((previous) =>
        Math.max(0, previous - 1)
      );
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [resendTimer]);

  // Automatically request an OTP when arriving from login.
  useEffect(() => {
    if (
      source !== "login" ||
      !userId ||
      !email ||
      autoSendStarted.current
    ) {
      return;
    }

    autoSendStarted.current = true;

    let cancelled = false;

    const sendOTP = async () => {
      if (!API_URI) {
        setAutoSendMessage({
          type: "error",
          text: "Backend API URL is not configured.",
        });
        return;
      }

      try {
        const response = await fetch(
          `${API_URI}/api/v1/users/resend-otp`,
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({ userId }),
          }
        );

        const result = await readResponse(response);

        if (cancelled) return;

        if (response.ok) {
          setResendTimer(RESEND_COOLDOWN);

          setAutoSendMessage({
            type: "success",
            text: "A verification code has been sent to your email.",
          });
        } else if (response.status === 429) {
          setAutoSendMessage({
            type: "info",
            text:
              result.message ||
              "A verification code was recently sent. Please check your inbox.",
          });
        } else {
          setAutoSendMessage({
            type: "error",
            text:
              result.message ||
              "Unable to send the verification code. Please try again.",
          });
        }
      } catch (error) {
        if (!cancelled) {
          console.error("AUTOMATIC OTP ERROR:", error);

          setAutoSendMessage({
            type: "error",
            text: "Unable to connect to the server. Please try again.",
          });
        }
      }
    };

    sendOTP();

    return () => {
      cancelled = true;
    };
  }, [source, userId, email]);

  // Restart timer after successful manual resend.
  useEffect(() => {
    if (actionData?.resendSuccess) {
      setResendTimer(RESEND_COOLDOWN);
      setOtp(Array(OTP_LENGTH).fill(""));
      setPassword("");
      inputRefs.current[0]?.focus();
    }
  }, [actionData]);


  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  const handleOtpChange = (index, value) => {
    const digits = value.replace(/\D/g, "");

    if (!digits) {
      const updated = [...otp];
      updated[index] = "";
      setOtp(updated);
      return;
    }

    if (digits.length > 1) {
      const pastedDigits = digits
        .slice(0, OTP_LENGTH)
        .split("");

      const updated = Array(OTP_LENGTH).fill("");

      pastedDigits.forEach((digit, position) => {
        updated[position] = digit;
      });

      setOtp(updated);

      inputRefs.current[
        Math.min(pastedDigits.length, OTP_LENGTH) - 1
      ]?.focus();

      return;
    }

    const updated = [...otp];
    updated[index] = digits;

    setOtp(updated);

    if (index < OTP_LENGTH - 1) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index, event) => {
    if (
      event.key === "Backspace" &&
      !otp[index] &&
      index > 0
    ) {
      inputRefs.current[index - 1]?.focus();
    }

    if (event.key === "ArrowLeft" && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }

    if (
      event.key === "ArrowRight" &&
      index < OTP_LENGTH - 1
    ) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (event) => {
    event.preventDefault();

    const digits = event.clipboardData
      .getData("text")
      .replace(/\D/g, "")
      .slice(0, OTP_LENGTH);

    if (!digits) return;

    const updated = Array(OTP_LENGTH).fill("");

    digits.split("").forEach((digit, index) => {
      updated[index] = digit;
    });

    setOtp(updated);

    inputRefs.current[
      Math.min(digits.length, OTP_LENGTH) - 1
    ]?.focus();
  };

  return (
    <main className="verification-preview">
      <section
        className="verification-card"
        aria-labelledby="verification-title"
      >
        <div className="verification-brand">
          <Brand href="/" />
        </div>

        <div className="verification-icon">
          <MailCheck size={27} />
        </div>

        <p className="verification-eyebrow">
          Account setup
        </p>

        <h1 id="verification-title">
          Verify your email
        </h1>

        <p className="verification-description">
          {source === "login"
            ? "Your account hasn't been verified yet. Check your inbox for a verification code sent to "
            : "We've sent a six-digit verification code to "}
          <strong>{email || "your registered email"}</strong>.
          Enter the code below to activate your account.
        </p>

        {!userId || !email ? (
          <div
            className="verification-message is-error"
            role="alert"
          >
            <AlertCircle size={16} />
            <span>
              Registration information is missing.
              Please register again.
            </span>
          </div>
        ) : (
          <>
            {autoSendMessage && (
              <div
                className={`verification-message ${
                  autoSendMessage.type === "success"
                    ? "is-success"
                    : autoSendMessage.type === "error"
                      ? "is-error"
                      : ""
                }`}
                role="status"
              >
                {autoSendMessage.type === "error" ? (
                  <AlertCircle size={16} />
                ) : (
                  <CheckCircle2 size={16} />
                )}

                <span>{autoSendMessage.text}</span>
              </div>
            )}

            <Form
              method="post"
              className="verification-form"
            >
              <input
                type="hidden"
                name="userId"
                value={userId}
              />

              <input
                type="hidden"
                name="email"
                value={email}
              />

              <input
                type="hidden"
                name="otp"
                value={otpCode}
              />

              <input
                type="hidden"
                name="intent"
                value="verify"
              />

              <label className="verification-label">
                Verification code
              </label>

              <div
                className="verification-code-inputs"
                role="group"
                aria-label="Six-digit verification code"
              >
                {otp.map((digit, index) => (
                  <input
                    key={index}
                    ref={(element) => {
                      inputRefs.current[index] = element;
                    }}
                    className="verification-code-box"
                    type="text"
                    inputMode="numeric"
                    autoComplete={
                      index === 0 ? "one-time-code" : "off"
                    }
                    maxLength={6}
                    value={digit}
                    disabled={isSubmitting}
                    aria-label={`Verification digit ${index + 1}`}
                    onChange={(event) =>
                      handleOtpChange(index, event.target.value)
                    }
                    onKeyDown={(event) =>
                      handleKeyDown(index, event)
                    }
                    onPaste={handlePaste}
                  />
                ))}
              </div>

              <label className="verification-label">
                Confirm your password to sign in
              </label>

              <div className="verification-password-wrapper">
                <input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(event) =>
                    setPassword(event.target.value)
                  }
                  placeholder="Enter your password"
                  disabled={isSubmitting}
                  required
                />

                <button
                  type="button"
                  onClick={() =>
                    setShowPassword((previous) => !previous)
                  }
                  aria-label={
                    showPassword ? "Hide password" : "Show password"
                  }
                >
                  {showPassword ? (
                    <EyeOff size={18} />
                  ) : (
                    <Eye size={18} />
                  )}
                </button>
              </div>

              {error && !actionData?.emailVerified && (
                <div
                  className="verification-message is-error"
                  role="alert"
                >
                  <AlertCircle size={16} />
                  <span>{error}</span>
                </div>
              )}

              {actionData?.emailVerified && (
                <div
                  className="verification-message is-error"
                  role="alert"
                >
                  <AlertCircle size={16} />
                  <span>{error}</span>
                  <Link to="/login">
                    Sign in
                  </Link>
                </div>
              )}

              {actionData?.resendSuccess && (
                <div
                  className="verification-message is-success"
                  role="status"
                >
                  <CheckCircle2 size={16} />
                  <span>
                    A new verification code has been sent.
                  </span>
                </div>
              )}

              <button
                className="verification-action"
                type="submit"
                disabled={
                  !isOtpComplete ||
                  !password ||
                  isSubmitting
                }
              >
                {isVerifying ? (
                  <>
                    <Loader2
                      className="verification-spinner"
                      size={18}
                    />
                    Verifying...
                  </>
                ) : (
                  "Verify email"
                )}
              </button>
            </Form>

            <div className="verification-resend">
              <span>Didn't receive the code?</span>

              <Form method="post">
                <input
                  type="hidden"
                  name="userId"
                  value={userId}
                />

                <input
                  type="hidden"
                  name="email"
                  value={email}
                />

                <button
                  type="submit"
                  name="intent"
                  value="resend"
                  className="verification-resend-button"
                  disabled={resendTimer > 0 || isSubmitting}
                >
                  {isResending ? (
                    <>
                      <Loader2
                        className="verification-spinner"
                        size={15}
                      />
                      Sending...
                    </>
                  ) : resendTimer > 0 ? (
                    `Resend code in ${resendTimer}s`
                  ) : (
                    <>
                      <RefreshCw size={14} />
                      Resend code
                    </>
                  )}
                </button>
              </Form>
            </div>
          </>
        )}

        <footer className="verification-footer">
          <span>
            © {new Date().getFullYear()} NotifyX
          </span>

          <Link to="/login">
            <ArrowLeft size={14} />
            Back to sign in
          </Link>
        </footer>
      </section>
    </main>
  );
}
