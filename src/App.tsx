import { useState, useEffect, useRef } from "react";

// ============================================================
// FIREBASE SETUP GUIDE
// ============================================================
// 1. Go to https://console.firebase.google.com
// 2. Create project → Enable Firestore Database (test mode)
// 3. Project Settings → General → Copy config into FIREBASE_CONFIG
// 4. Project Settings → Cloud Messaging → Copy VAPID key below
// 5. In Firestore, create a collection called "cases"
// 6. Create a collection called "fcmTokens" (for push tokens)
// ============================================================

const FIREBASE_CONFIG = {
  apiKey: "AIzaSyDEH_ymExHOwVG8EcmP63Mb0zgrBdhxZdc",
  authDomain: "edhkl-activation.firebaseapp.com",
  projectId: "edhkl-activation",
  storageBucket: "edhkl-activation.firebasestorage.app",
  messagingSenderId: "235775301318",
  appId: "1:235775301318:web:6458f492aba1e4e35569c7",
};

const VAPID_KEY = "EvwUuwtTWWTEN7uHCFFNNiT921a_sMGyenxkSmi_kXM";

// ============================================================
// FIREBASE INTEGRATION — ACTIVE
// ============================================================
import { initializeApp } from "firebase/app";
import { getFirestore, collection, addDoc, onSnapshot, query, orderBy } from "firebase/firestore";
import { getMessaging, getToken, onMessage } from "firebase/messaging";

const app = initializeApp(FIREBASE_CONFIG);
const db  = getFirestore(app);
const messaging = getMessaging(app);

// Save new case to Firestore
const saveCase = (caseData) =>
  addDoc(collection(db, "cases"), caseData);

// Real-time listener for all cases
const listenCases = (callback) => {
  const q = query(collection(db, "cases"), orderBy("timestamp", "desc"));
  return onSnapshot(q, (snap) =>
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })))
  );
};

// Request push notification permission & store FCM token
const requestPushPermission = async () => {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return null;
  const token = await getToken(messaging, { vapidKey: VAPID_KEY });
  await addDoc(collection(db, "fcmTokens"), {
    token,
    platform: /iPhone|iPad/.test(navigator.userAgent) ? "ios" : "android",
    registeredAt: new Date().toISOString(),
  });
  return token;
};

// Handle foreground messages
onMessage(messaging, (payload) => console.log("FCM foreground:", payload));

// ============================================================
// FIREBASE CLOUD FUNCTION — deploy once to send push on activation
// Save this as functions/index.js in your Firebase project
// ============================================================
/*
const functions = require("firebase-functions");
const admin     = require("firebase-admin");
admin.initializeApp();

exports.onCaseActivated = functions.firestore
  .document("cases/{caseId}")
  .onCreate(async (snap) => {
    const { type, location, patientAge, patientGender, severity } = snap.data();

    const titles = {
      polytrauma: "🦴 POLYTRAUMA ACTIVATED",
      cpr:        "❤️ CPR / CARDIAC ARREST",
      stroke:     "🧠 STROKE PROTOCOL",
    };

    const tokensSnap = await admin.firestore().collection("fcmTokens").get();
    const tokens = tokensSnap.docs.map((d) => d.data().token).filter(Boolean);
    if (!tokens.length) return;

    await admin.messaging().sendEachForMulticast({
      tokens,
      notification: {
        title: titles[type] || "Emergency Activation",
        body:  `${location} · ${patientAge}y/o ${patientGender} · ${severity.toUpperCase()}`,
      },
      webpush: {
        notification: { requireInteraction: true, icon: "/icon-192.png" },
      },
    });
  });
*/

// ============================================================
// MOCK DATA — replaced by Firestore in production
// ============================================================
let mockCases = [
  {
    id: "demo-1",
    type: "stroke",
    patientAge: 67,
    patientGender: "Male",
    location: "Bay 3 - Resus",
    severity: "critical",
    activatedBy: "Dr. Amir",
    timestamp: new Date(Date.now() - 4 * 60000).toISOString(),
    notes: "Last seen well 2 hours ago. FAST positive.",
    status: "active",
    teams: ["Neurology", "CT Imaging", "Stroke Nurse"],
  },
  {
    id: "demo-2",
    type: "polytrauma",
    patientAge: 34,
    patientGender: "Female",
    location: "Trauma Bay 1",
    severity: "major",
    activatedBy: "Dr. Siti",
    timestamp: new Date(Date.now() - 14 * 60000).toISOString(),
    notes: "MVA, GCS 13, suspected pelvic fracture.",
    status: "active",
    teams: ["Trauma Surgery", "Orthopaedics", "Anaesthesiology", "ICU"],
  },
];
let mockListeners = [];
const notifyListeners = () => mockListeners.forEach((fn) => fn([...mockCases]));

// ============================================================
// ALERT SOUND via Web Audio API (no file needed)
// ============================================================
const playAlertSound = () => {
  try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    [
      [0, 880],
      [0.28, 1100],
      [0.56, 880],
    ].forEach(([t, freq]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.setValueAtTime(freq, ctx.currentTime + t);
      gain.gain.setValueAtTime(0.35, ctx.currentTime + t);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + t + 0.25);
      osc.start(ctx.currentTime + t);
      osc.stop(ctx.currentTime + t + 0.25);
    });
  } catch (_) {}
};

// ============================================================
// CONFIG
// ============================================================
const CASE_TYPES = {
  polytrauma: {
    label: "Polytrauma",
    icon: "🦴",
    color: "#FF6B35",
    accent: "#FF8C5A",
    bg: "rgba(255,107,53,0.12)",
    teams: [
      "Trauma Surgery",
      "Orthopaedics",
      "Anaesthesiology",
      "ICU",
      "Blood Bank",
    ],
    description: "Major trauma with multiple injuries",
  },
  cpr: {
    label: "CPR / Cardiac Arrest",
    icon: "❤️",
    color: "#E63946",
    accent: "#FF4D58",
    bg: "rgba(230,57,70,0.12)",
    teams: ["Resuscitation Team", "Cardiology", "ICU", "Pharmacy"],
    description: "Cardiac arrest requiring resuscitation",
  },
  stroke: {
    label: "Stroke Protocol",
    icon: "🧠",
    color: "#4361EE",
    accent: "#6278F0",
    bg: "rgba(67,97,238,0.12)",
    teams: ["Neurology", "CT Imaging", "Stroke Nurse", "Pharmacy"],
    description: "Acute stroke — time is brain",
  },
};

const SEVERITY = [
  { value: "critical", label: "CRITICAL", color: "#E63946" },
  { value: "major", label: "MAJOR", color: "#FF6B35" },
  { value: "moderate", label: "MODERATE", color: "#F4A261" },
];

const LOCATIONS = [
  "Resus Bay 1",
  "Resus Bay 2",
  "Resus Bay 3",
  "Trauma Bay 1",
  "Trauma Bay 2",
  "Bay 3",
  "Bay 4",
  "Bay 5",
  "Triage Area",
  "Ambulance Bay",
];

const timeAgo = (iso) => {
  const s = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.floor(s / 60)}m ago`;
  return `${Math.floor(s / 3600)}h ago`;
};
const elapsed = (iso) => Math.floor((Date.now() - new Date(iso)) / 60000);

// ============================================================
// NOTIFICATION HOOK
// ============================================================
function useNotifications() {
  const [perm, setPerm] = useState(
    typeof Notification !== "undefined" ? Notification.permission : "denied",
  );
  const request = async () => {
    if (typeof Notification === "undefined") return;
    return requestPushPermission();
    const r = await Notification.requestPermission();
    setPerm(r);
  };
  const send = (title, body) => {
    if (perm === "granted")
      new Notification(title, {
        body,
        requireInteraction: true,
        tag: "ed-alert",
      });
  };
  return { perm, request, send };
}

// ============================================================
// SHARED STYLES
// ============================================================
const S = {
  label: { display: "flex", flexDirection: "column", gap: 6 },
  ltext: {
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 11,
    color: "rgba(255,255,255,0.35)",
    letterSpacing: 0.8,
    textTransform: "uppercase",
  },
  input: {
    background: "rgba(255,255,255,0.06)",
    border: "1.5px solid rgba(255,255,255,0.1)",
    borderRadius: 12,
    padding: "12px 14px",
    color: "#fff",
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 14,
    outline: "none",
    width: "100%",
    boxSizing: "border-box",
  },
  back: {
    flex: 1,
    padding: "15px",
    borderRadius: 14,
    background: "rgba(255,255,255,0.06)",
    border: "none",
    color: "rgba(255,255,255,0.45)",
    fontFamily: "'DM Sans', sans-serif",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
  },
};

// ============================================================
// PULSE RING
// ============================================================
const PulseRing = ({ color }) => (
  <span
    style={{
      position: "absolute",
      inset: -5,
      borderRadius: "50%",
      border: `2px solid ${color}`,
      animation: "pulseRing 1.8s ease-out infinite",
      pointerEvents: "none",
    }}
  />
);

// ============================================================
// HOME SCREEN PROMPT
// ============================================================
function HomeScreenPrompt({ onDismiss }) {
  const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const isStandalone = window.matchMedia("(display-mode: standalone)").matches;
  if (isStandalone) return null;
  return (
    <div
      style={{
        margin: "10px 20px 0",
        background: "rgba(67,97,238,0.1)",
        border: "1.5px solid rgba(67,97,238,0.28)",
        borderRadius: 14,
        padding: "13px 15px",
        display: "flex",
        gap: 11,
        alignItems: "flex-start",
      }}
    >
      <span style={{ fontSize: 20, flexShrink: 0 }}>📲</span>
      <div style={{ flex: 1 }}>
        <div
          style={{
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 13,
            fontWeight: 700,
            color: "#6278F0",
            marginBottom: 3,
          }}
        >
          Add to Home Screen for Push Alerts
        </div>
        <div
          style={{
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 12,
            color: "rgba(255,255,255,0.4)",
            lineHeight: 1.55,
          }}
        >
          {isIOS ? (
            <>
              Open in <b style={{ color: "rgba(255,255,255,0.65)" }}>Safari</b>{" "}
              → tap <b style={{ color: "rgba(255,255,255,0.65)" }}>Share ↑</b> →{" "}
              <b style={{ color: "rgba(255,255,255,0.65)" }}>
                "Add to Home Screen"
              </b>
            </>
          ) : (
            <>
              Tap <b style={{ color: "rgba(255,255,255,0.65)" }}>⋮ menu</b> →{" "}
              <b style={{ color: "rgba(255,255,255,0.65)" }}>
                "Add to Home Screen"
              </b>
            </>
          )}
        </div>
      </div>
      <button
        onClick={onDismiss}
        style={{
          background: "none",
          border: "none",
          color: "rgba(255,255,255,0.25)",
          cursor: "pointer",
          fontSize: 16,
          padding: 0,
          flexShrink: 0,
        }}
      >
        ✕
      </button>
    </div>
  );
}

// ============================================================
// ACTIVATION FORM
// ============================================================
function ActivationForm({ onActivate, notif }) {
  const [step, setStep] = useState(1);
  const [form, setForm] = useState({
    type: "",
    patientAge: "",
    patientGender: "",
    location: "",
    severity: "critical",
    notes: "",
    activatedBy: "",
  });
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setBusy(true);
    await new Promise((r) => setTimeout(r, 900));
    const c = {
      id: `case-${Date.now()}`,
      ...form,
      teams: CASE_TYPES[form.type].teams,
      timestamp: new Date().toISOString(),
      status: "active",
    };
    await saveCase(c);
    playAlertSound();
    notif.send(
      `🚨 ${CASE_TYPES[form.type].label} Activated`,
      `${form.location} · ${form.patientAge}y/o ${form.patientGender} · ${form.severity.toUpperCase()}`,
    );
    setBusy(false);
    setDone(true);
    onActivate?.(c);
    setTimeout(() => {
      setDone(false);
      setStep(1);
      setForm({
        type: "",
        patientAge: "",
        patientGender: "",
        location: "",
        severity: "critical",
        notes: "",
        activatedBy: "",
      });
    }, 3400);
  };

  const cfg = CASE_TYPES[form.type];

  if (done)
    return (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 16,
          padding: "64px 24px",
          textAlign: "center",
        }}
      >
        <div
          style={{
            width: 80,
            height: 80,
            borderRadius: "50%",
            background: "rgba(56,201,106,0.1)",
            border: "2px solid rgba(56,201,106,0.3)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 36,
            animation: "scaleIn 0.4s ease",
          }}
        >
          ✓
        </div>
        <div
          style={{
            fontFamily: "'DM Serif Display', serif",
            fontSize: 26,
            color: "#38C96A",
          }}
        >
          Case Activated
        </div>
        <div
          style={{
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 13,
            color: "rgba(255,255,255,0.35)",
          }}
        >
          Push notification sent • Teams alerted
        </div>
        <div
          style={{
            display: "flex",
            gap: 7,
            flexWrap: "wrap",
            justifyContent: "center",
            marginTop: 6,
          }}
        >
          {cfg?.teams.map((t) => (
            <span
              key={t}
              style={{
                padding: "5px 12px",
                borderRadius: 20,
                background: cfg.bg,
                border: `1px solid ${cfg.color}40`,
                color: cfg.accent,
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              {t}
            </span>
          ))}
        </div>
      </div>
    );

  return (
    <div style={{ padding: "0 0 32px" }}>
      {/* Step bar */}
      <div style={{ display: "flex", gap: 6, padding: "14px 20px 20px" }}>
        {[1, 2, 3].map((s) => (
          <div
            key={s}
            style={{
              flex: 1,
              height: 3,
              borderRadius: 2,
              background: s <= step ? "#4361EE" : "rgba(255,255,255,0.08)",
              transition: "background 0.3s",
            }}
          />
        ))}
      </div>

      {/* Step 1: Case type */}
      {step === 1 && (
        <div style={{ padding: "0 20px" }}>
          <div
            style={{
              fontFamily: "'DM Serif Display', serif",
              fontSize: 22,
              color: "#fff",
              marginBottom: 4,
            }}
          >
            Select Case Type
          </div>
          <div
            style={{
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 13,
              color: "rgba(255,255,255,0.35)",
              marginBottom: 20,
            }}
          >
            Which emergency protocol?
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
            {Object.entries(CASE_TYPES).map(([key, c]) => (
              <button
                key={key}
                onClick={() => {
                  set("type", key);
                  setStep(2);
                }}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 14,
                  padding: "18px",
                  borderRadius: 16,
                  background: "rgba(255,255,255,0.04)",
                  border: "1.5px solid rgba(255,255,255,0.08)",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "border-color 0.15s",
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.borderColor = c.color)
                }
                onMouseLeave={(e) =>
                  (e.currentTarget.style.borderColor = "rgba(255,255,255,0.08)")
                }
              >
                <div
                  style={{
                    width: 50,
                    height: 50,
                    borderRadius: 14,
                    background: c.bg,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 26,
                    flexShrink: 0,
                  }}
                >
                  {c.icon}
                </div>
                <div style={{ flex: 1 }}>
                  <div
                    style={{
                      fontFamily: "'DM Sans', sans-serif",
                      fontSize: 15,
                      fontWeight: 700,
                      color: "#fff",
                    }}
                  >
                    {c.label}
                  </div>
                  <div
                    style={{
                      fontFamily: "'DM Sans', sans-serif",
                      fontSize: 12,
                      color: "rgba(255,255,255,0.3)",
                      marginTop: 3,
                    }}
                  >
                    {c.description}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      gap: 4,
                      flexWrap: "wrap",
                      marginTop: 7,
                    }}
                  >
                    {c.teams.slice(0, 3).map((t) => (
                      <span
                        key={t}
                        style={{
                          fontSize: 10,
                          color: c.accent,
                          background: c.bg,
                          padding: "2px 8px",
                          borderRadius: 10,
                          fontFamily: "'DM Sans', sans-serif",
                          fontWeight: 600,
                        }}
                      >
                        {t}
                      </span>
                    ))}
                    {c.teams.length > 3 && (
                      <span
                        style={{
                          fontSize: 10,
                          color: "rgba(255,255,255,0.25)",
                          fontFamily: "'DM Sans', sans-serif",
                        }}
                      >
                        +{c.teams.length - 3}
                      </span>
                    )}
                  </div>
                </div>
                <span style={{ color: "rgba(255,255,255,0.2)", fontSize: 22 }}>
                  ›
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Step 2: Details */}
      {step === 2 && (
        <div style={{ padding: "0 20px" }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              marginBottom: 4,
            }}
          >
            <span style={{ fontSize: 22 }}>{cfg?.icon}</span>
            <div
              style={{
                fontFamily: "'DM Serif Display', serif",
                fontSize: 22,
                color: "#fff",
              }}
            >
              {cfg?.label}
            </div>
          </div>
          <div
            style={{
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 13,
              color: "rgba(255,255,255,0.35)",
              marginBottom: 20,
            }}
          >
            Patient & location details
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <label style={S.label}>
              <span style={S.ltext}>Severity</span>
              <div style={{ display: "flex", gap: 8 }}>
                {SEVERITY.map((sv) => (
                  <button
                    key={sv.value}
                    onClick={() => set("severity", sv.value)}
                    style={{
                      flex: 1,
                      padding: "11px 4px",
                      borderRadius: 12,
                      background:
                        form.severity === sv.value
                          ? sv.color + "20"
                          : "rgba(255,255,255,0.04)",
                      border: `1.5px solid ${form.severity === sv.value ? sv.color : "rgba(255,255,255,0.1)"}`,
                      color:
                        form.severity === sv.value
                          ? sv.color
                          : "rgba(255,255,255,0.35)",
                      fontFamily: "'DM Sans', sans-serif",
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                      letterSpacing: 0.4,
                      transition: "all 0.15s",
                    }}
                  >
                    {sv.label}
                  </button>
                ))}
              </div>
            </label>
            <div style={{ display: "flex", gap: 10 }}>
              <label style={{ ...S.label, flex: 1 }}>
                <span style={S.ltext}>Age</span>
                <input
                  type="number"
                  placeholder="45"
                  value={form.patientAge}
                  onChange={(e) => set("patientAge", e.target.value)}
                  style={S.input}
                />
              </label>
              <label style={{ ...S.label, flex: 1 }}>
                <span style={S.ltext}>Gender</span>
                <select
                  value={form.patientGender}
                  onChange={(e) => set("patientGender", e.target.value)}
                  style={S.input}
                >
                  <option value="">Select</option>
                  <option>Male</option>
                  <option>Female</option>
                  <option>Unknown</option>
                </select>
              </label>
            </div>
            <label style={S.label}>
              <span style={S.ltext}>Location</span>
              <select
                value={form.location}
                onChange={(e) => set("location", e.target.value)}
                style={S.input}
              >
                <option value="">Select location</option>
                {LOCATIONS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </label>
            <label style={S.label}>
              <span style={S.ltext}>Activated By</span>
              <input
                type="text"
                placeholder="Your name / MO ID"
                value={form.activatedBy}
                onChange={(e) => set("activatedBy", e.target.value)}
                style={S.input}
              />
            </label>
            <label style={S.label}>
              <span style={S.ltext}>Clinical Notes (optional)</span>
              <textarea
                placeholder="Brief clinical summary..."
                value={form.notes}
                onChange={(e) => set("notes", e.target.value)}
                rows={3}
                style={{ ...S.input, resize: "none", lineHeight: 1.5 }}
              />
            </label>
          </div>
          <div style={{ display: "flex", gap: 10, marginTop: 20 }}>
            <button onClick={() => setStep(1)} style={S.back}>
              ← Back
            </button>
            <button
              onClick={() => setStep(3)}
              disabled={!form.location || !form.patientAge || !form.activatedBy}
              style={{
                flex: 2,
                padding: "15px",
                borderRadius: 14,
                border: "none",
                color: "#fff",
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 14,
                fontWeight: 700,
                cursor:
                  form.location && form.patientAge && form.activatedBy
                    ? "pointer"
                    : "not-allowed",
                background:
                  form.location && form.patientAge && form.activatedBy
                    ? cfg?.color
                    : "rgba(255,255,255,0.07)",
                transition: "background 0.2s",
              }}
            >
              Review →
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Confirm */}
      {step === 3 && (
        <div style={{ padding: "0 20px" }}>
          <div
            style={{
              fontFamily: "'DM Serif Display', serif",
              fontSize: 22,
              color: "#fff",
              marginBottom: 4,
            }}
          >
            Confirm Activation
          </div>
          <div
            style={{
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 13,
              color: "rgba(255,255,255,0.35)",
              marginBottom: 18,
            }}
          >
            All teams will be notified immediately
          </div>
          <div
            style={{
              background: "rgba(255,255,255,0.04)",
              borderRadius: 16,
              padding: 18,
              border: "1px solid rgba(255,255,255,0.07)",
              marginBottom: 14,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 12,
                paddingBottom: 14,
                marginBottom: 12,
                borderBottom: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: 14,
                  background: cfg?.bg,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontSize: 26,
                }}
              >
                {cfg?.icon}
              </div>
              <div>
                <div
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 16,
                    fontWeight: 700,
                    color: cfg?.accent,
                  }}
                >
                  {cfg?.label}
                </div>
                <div
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 12,
                    color: SEVERITY.find((s) => s.value === form.severity)
                      ?.color,
                    fontWeight: 700,
                    letterSpacing: 0.5,
                    marginTop: 2,
                  }}
                >
                  {form.severity.toUpperCase()}
                </div>
              </div>
            </div>
            {[
              ["Patient", `${form.patientAge}y/o ${form.patientGender}`],
              ["Location", form.location],
              ["Activated By", form.activatedBy],
              ...(form.notes ? [["Notes", form.notes]] : []),
            ].map(([k, v]) => (
              <div
                key={k}
                style={{ display: "flex", gap: 12, marginBottom: 9 }}
              >
                <span
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 12,
                    color: "rgba(255,255,255,0.28)",
                    width: 82,
                    flexShrink: 0,
                  }}
                >
                  {k}
                </span>
                <span
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 13,
                    color: "rgba(255,255,255,0.75)",
                    lineHeight: 1.4,
                  }}
                >
                  {v}
                </span>
              </div>
            ))}
          </div>
          <div style={{ marginBottom: 18 }}>
            <div
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 11,
                color: "rgba(255,255,255,0.28)",
                marginBottom: 8,
                letterSpacing: 1,
                textTransform: "uppercase",
              }}
            >
              Notifying these teams
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {cfg?.teams.map((t) => (
                <span
                  key={t}
                  style={{
                    padding: "5px 12px",
                    borderRadius: 20,
                    background: cfg.bg,
                    border: `1px solid ${cfg.color}40`,
                    color: cfg.accent,
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div style={{ display: "flex", gap: 10 }}>
            <button onClick={() => setStep(2)} style={S.back}>
              ← Edit
            </button>
            <button
              onClick={submit}
              disabled={busy}
              style={{
                flex: 2,
                padding: "15px",
                borderRadius: 14,
                border: "none",
                color: "#fff",
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 15,
                fontWeight: 800,
                cursor: busy ? "not-allowed" : "pointer",
                background: busy ? "rgba(255,255,255,0.07)" : cfg?.color,
                boxShadow: busy ? "none" : `0 4px 24px ${cfg?.color}55`,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
                transition: "all 0.2s",
                letterSpacing: 0.3,
              }}
            >
              {busy ? (
                <>
                  <span
                    style={{
                      animation: "spin 0.7s linear infinite",
                      display: "inline-block",
                    }}
                  >
                    ◌
                  </span>{" "}
                  Activating...
                </>
              ) : (
                "🚨 ACTIVATE NOW"
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// CASE CARD
// ============================================================
function CaseCard({ c, expanded, onToggle }) {
  const cfg = CASE_TYPES[c.type];
  const min = elapsed(c.timestamp);
  const sev = SEVERITY.find((s) => s.value === c.severity);
  const isNew = min < 10;

  return (
    <div
      onClick={onToggle}
      style={{
        borderRadius: 16,
        background: "rgba(255,255,255,0.04)",
        border: `1.5px solid ${expanded ? cfg.color + "65" : isNew ? cfg.color + "28" : "rgba(255,255,255,0.07)"}`,
        overflow: "hidden",
        cursor: "pointer",
        transition: "border-color 0.2s",
      }}
    >
      <div
        style={{
          padding: "16px 18px",
          display: "flex",
          gap: 14,
          alignItems: "flex-start",
        }}
      >
        <div style={{ position: "relative", flexShrink: 0 }}>
          <div
            style={{
              width: 46,
              height: 46,
              borderRadius: 13,
              background: cfg.bg,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 24,
            }}
          >
            {cfg.icon}
          </div>
          {isNew && <PulseRing color={cfg.color} />}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 8,
              marginBottom: 3,
            }}
          >
            <div
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 15,
                fontWeight: 700,
                color: cfg.accent,
              }}
            >
              {cfg.label}
            </div>
            <div
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 11,
                color: isNew ? "#38C96A" : "rgba(255,255,255,0.28)",
                fontWeight: isNew ? 700 : 400,
                display: "flex",
                alignItems: "center",
                gap: 5,
                flexShrink: 0,
              }}
            >
              {isNew && (
                <span
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: "50%",
                    background: "#38C96A",
                    display: "inline-block",
                    animation: "blink 1s ease infinite",
                  }}
                />
              )}
              {timeAgo(c.timestamp)}
            </div>
          </div>
          <div
            style={{
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 12,
              color: "rgba(255,255,255,0.4)",
            }}
          >
            {c.location} · {c.patientAge}y/o {c.patientGender}
          </div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginTop: 7,
            }}
          >
            <span
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 10,
                fontWeight: 700,
                color: sev?.color,
                background: sev?.color + "18",
                padding: "3px 9px",
                borderRadius: 20,
                letterSpacing: 0.5,
              }}
            >
              {sev?.label}
            </span>
            <span
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 11,
                color: "rgba(255,255,255,0.22)",
              }}
            >
              ⏱ {min}m elapsed
            </span>
          </div>
        </div>
      </div>
      {expanded && (
        <div
          style={{
            padding: "0 18px 16px",
            borderTop: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          {c.notes && (
            <div
              style={{
                padding: "12px 0",
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 13,
                color: "rgba(255,255,255,0.5)",
                lineHeight: 1.6,
                borderBottom: "1px solid rgba(255,255,255,0.06)",
              }}
            >
              {c.notes}
            </div>
          )}
          <div style={{ paddingTop: 12 }}>
            <div
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 10,
                color: "rgba(255,255,255,0.25)",
                marginBottom: 8,
                letterSpacing: 1,
                textTransform: "uppercase",
              }}
            >
              Notified Teams
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {c.teams.map((t) => (
                <span
                  key={t}
                  style={{
                    padding: "5px 11px",
                    borderRadius: 20,
                    background: cfg.bg,
                    border: `1px solid ${cfg.color}40`,
                    color: cfg.accent,
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 11,
                    fontWeight: 600,
                  }}
                >
                  {t}
                </span>
              ))}
            </div>
          </div>
          <div
            style={{
              marginTop: 12,
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 11,
              color: "rgba(255,255,255,0.22)",
            }}
          >
            By {c.activatedBy} · {new Date(c.timestamp).toLocaleTimeString()}
          </div>
        </div>
      )}
    </div>
  );
}

// ============================================================
// DASHBOARD
// ============================================================
function Dashboard({ newCaseId }) {
  const [cases, setCases] = useState([...mockCases]);
  const [expanded, setExpanded] = useState(null);
  const [filter, setFilter] = useState("all");
  const [, tick] = useState(0);

  useEffect(() => {
    return listenCases(setCases);
  }, []);

  useEffect(() => {
    if (newCaseId) setExpanded(newCaseId);
  }, [newCaseId]);
  useEffect(() => {
    const t = setInterval(() => tick((n) => n + 1), 30000);
    return () => clearInterval(t);
  }, []);

  const filtered =
    filter === "all" ? cases : cases.filter((c) => c.type === filter);
  const counts = Object.keys(CASE_TYPES).reduce(
    (a, k) => ({ ...a, [k]: cases.filter((c) => c.type === k).length }),
    {},
  );

  return (
    <div style={{ padding: "0 0 32px" }}>
      {/* Filter bar */}
      <div
        style={{
          display: "flex",
          gap: 7,
          padding: "12px 20px 16px",
          overflowX: "auto",
          scrollbarWidth: "none",
        }}
      >
        <button
          onClick={() => setFilter("all")}
          style={{
            flex: "0 0 auto",
            padding: "8px 14px",
            borderRadius: 10,
            background:
              filter === "all"
                ? "rgba(255,255,255,0.1)"
                : "rgba(255,255,255,0.04)",
            border: `1.5px solid ${filter === "all" ? "rgba(255,255,255,0.2)" : "rgba(255,255,255,0.07)"}`,
            cursor: "pointer",
            fontFamily: "'DM Sans', sans-serif",
            fontSize: 12,
            fontWeight: 700,
            color: filter === "all" ? "#fff" : "rgba(255,255,255,0.3)",
            whiteSpace: "nowrap",
          }}
        >
          All ({cases.length})
        </button>
        {Object.entries(CASE_TYPES).map(([key, c]) => (
          <button
            key={key}
            onClick={() => setFilter(filter === key ? "all" : key)}
            style={{
              flex: "0 0 auto",
              padding: "8px 14px",
              borderRadius: 10,
              background: filter === key ? c.bg : "rgba(255,255,255,0.04)",
              border: `1.5px solid ${filter === key ? c.color : "rgba(255,255,255,0.07)"}`,
              cursor: "pointer",
              display: "flex",
              alignItems: "center",
              gap: 6,
              whiteSpace: "nowrap",
              transition: "all 0.15s",
            }}
          >
            <span style={{ fontSize: 14 }}>{c.icon}</span>
            <span
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 12,
                fontWeight: 700,
                color: filter === key ? c.accent : "rgba(255,255,255,0.3)",
              }}
            >
              {counts[key]}
            </span>
          </button>
        ))}
      </div>
      <div
        style={{
          padding: "0 20px",
          display: "flex",
          flexDirection: "column",
          gap: 10,
        }}
      >
        {filtered.length === 0 ? (
          <div style={{ textAlign: "center", padding: "52px 20px" }}>
            <div style={{ fontSize: 40, marginBottom: 12 }}>✅</div>
            <div
              style={{
                fontFamily: "'DM Sans', sans-serif",
                fontSize: 14,
                color: "rgba(255,255,255,0.2)",
              }}
            >
              No active cases
            </div>
          </div>
        ) : (
          filtered.map((c) => (
            <CaseCard
              key={c.id}
              c={c}
              expanded={expanded === c.id}
              onToggle={() => setExpanded(expanded === c.id ? null : c.id)}
            />
          ))
        )}
      </div>
    </div>
  );
}

// ============================================================
// IN-APP NOTIFICATION BANNER
// ============================================================
function NotificationBanner({ cases }) {
  const [shown, setShown] = useState(null);
  const prevLen = useRef(cases.length);

  useEffect(() => {
    if (cases.length > prevLen.current) {
      setShown(cases[0]);
      prevLen.current = cases.length;
      setTimeout(() => setShown(null), 6000);
    }
  }, [cases]);

  if (!shown) return null;
  const cfg = CASE_TYPES[shown.type];
  return (
    <div
      style={{
        position: "fixed",
        top: 16,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 999,
        maxWidth: 440,
        width: "calc(100% - 32px)",
        animation: "slideDown 0.35s ease",
      }}
    >
      <div
        style={{
          background: "#13131F",
          border: `2px solid ${cfg.color}`,
          borderRadius: 18,
          padding: "14px 18px",
          display: "flex",
          gap: 14,
          alignItems: "center",
          boxShadow: `0 12px 40px ${cfg.color}55, 0 4px 16px rgba(0,0,0,0.6)`,
        }}
      >
        <div
          style={{
            width: 46,
            height: 46,
            borderRadius: 13,
            background: cfg.bg,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontSize: 24,
            flexShrink: 0,
          }}
        >
          {cfg.icon}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 14,
              fontWeight: 800,
              color: cfg.accent,
            }}
          >
            🚨 {cfg.label} Activated
          </div>
          <div
            style={{
              fontFamily: "'DM Sans', sans-serif",
              fontSize: 12,
              color: "rgba(255,255,255,0.45)",
              marginTop: 2,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {shown.location} · {shown.patientAge}y/o {shown.patientGender} ·{" "}
            {shown.severity?.toUpperCase()}
          </div>
        </div>
        <button
          onClick={() => setShown(null)}
          style={{
            background: "none",
            border: "none",
            color: "rgba(255,255,255,0.2)",
            cursor: "pointer",
            fontSize: 18,
            padding: 4,
            flexShrink: 0,
          }}
        >
          ✕
        </button>
      </div>
    </div>
  );
}

// ============================================================
// ROOT APP
// ============================================================
export default function App() {
  const [tab, setTab] = useState("activate");
  const [cases, setCases] = useState([...mockCases]);
  const [newCaseId, setNewCaseId] = useState(null);
  const [showPrompt, setShowPrompt] = useState(true);
  const notif = useNotifications();

  useEffect(() => {
    const fn = (u) => setCases(u);
    mockListeners.push(fn);
    return () => {
      mockListeners = mockListeners.filter((f) => f !== fn);
    };
  }, []);

  const handleActivate = (c) => {
    setNewCaseId(c.id);
    setTimeout(() => setTab("dashboard"), 3500);
  };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Serif+Display&family=DM+Sans:wght@400;500;600;700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { background: #0D0D1A; }
        select option { background: #1A1A2E; color: #fff; }
        input::placeholder, textarea::placeholder { color: rgba(255,255,255,0.18); }
        input:focus, textarea:focus, select:focus { border-color: rgba(255,255,255,0.28) !important; }
        ::-webkit-scrollbar { width: 0; height: 0; }
        @keyframes pulseRing { 0%{transform:scale(1);opacity:.8} 100%{transform:scale(1.8);opacity:0} }
        @keyframes blink     { 0%,100%{opacity:1} 50%{opacity:.15} }
        @keyframes spin      { to{transform:rotate(360deg)} }
        @keyframes scaleIn   { from{transform:scale(.4);opacity:0} to{transform:scale(1);opacity:1} }
        @keyframes slideDown { from{transform:translateX(-50%) translateY(-24px);opacity:0} to{transform:translateX(-50%) translateY(0);opacity:1} }
      `}</style>

      <NotificationBanner cases={cases} />

      <div
        style={{
          minHeight: "100vh",
          background: "#0D0D1A",
          display: "flex",
          justifyContent: "center",
        }}
      >
        <div
          style={{
            width: "100%",
            maxWidth: 480,
            display: "flex",
            flexDirection: "column",
            minHeight: "100vh",
          }}
        >
          {/* ── Header ── */}
          <div
            style={{
              padding: "20px 20px 14px",
              background: "#0D0D1A",
              position: "sticky",
              top: 0,
              zIndex: 10,
              borderBottom: "1px solid rgba(255,255,255,0.05)",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                marginBottom: 14,
              }}
            >
              <div>
                <div
                  style={{
                    fontFamily: "'DM Serif Display', serif",
                    fontSize: 26,
                    color: "#fff",
                    letterSpacing: -0.5,
                    lineHeight: 1,
                  }}
                >
                  ED Activate
                </div>
                <div
                  style={{
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 12,
                    color: "rgba(255,255,255,0.28)",
                    marginTop: 4,
                  }}
                >
                  {new Date().toLocaleDateString("en-GB", {
                    weekday: "long",
                    day: "numeric",
                    month: "short",
                  })}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                {notif.perm === "granted" ? (
                  <div
                    style={{
                      padding: "5px 11px",
                      borderRadius: 20,
                      background: "rgba(56,201,106,0.1)",
                      border: "1px solid rgba(56,201,106,0.22)",
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    <span
                      style={{
                        width: 6,
                        height: 6,
                        borderRadius: "50%",
                        background: "#38C96A",
                        display: "block",
                        animation: "blink 2s ease infinite",
                      }}
                    />
                    <span
                      style={{
                        fontFamily: "'DM Sans', sans-serif",
                        fontSize: 11,
                        color: "#38C96A",
                        fontWeight: 600,
                      }}
                    >
                      Notifs ON
                    </span>
                  </div>
                ) : (
                  <button
                    onClick={notif.request}
                    style={{
                      padding: "6px 12px",
                      borderRadius: 20,
                      background: "rgba(230,57,70,0.1)",
                      border: "1px solid rgba(230,57,70,0.25)",
                      color: "#FF4D58",
                      fontFamily: "'DM Sans', sans-serif",
                      fontSize: 11,
                      fontWeight: 700,
                      cursor: "pointer",
                      display: "flex",
                      alignItems: "center",
                      gap: 5,
                    }}
                  >
                    🔔 Enable Alerts
                  </button>
                )}
                <div
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: 12,
                    background: "rgba(255,255,255,0.06)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 20,
                  }}
                >
                  🏥
                </div>
              </div>
            </div>
            {/* Tabs */}
            <div
              style={{
                display: "flex",
                gap: 4,
                background: "rgba(255,255,255,0.05)",
                borderRadius: 12,
                padding: 4,
              }}
            >
              {[
                ["activate", "🚨", "Activate Case"],
                [
                  "dashboard",
                  "📋",
                  `Live Cases${cases.length > 0 ? ` (${cases.length})` : ""}`,
                ],
              ].map(([key, icon, label]) => (
                <button
                  key={key}
                  onClick={() => setTab(key)}
                  style={{
                    flex: 1,
                    padding: "11px 8px",
                    borderRadius: 9,
                    background:
                      tab === key ? "rgba(255,255,255,0.1)" : "transparent",
                    border: "none",
                    color: tab === key ? "#fff" : "rgba(255,255,255,0.3)",
                    fontFamily: "'DM Sans', sans-serif",
                    fontSize: 13,
                    fontWeight: tab === key ? 700 : 500,
                    cursor: "pointer",
                    transition: "all 0.2s",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 6,
                  }}
                >
                  {icon} {label}
                </button>
              ))}
            </div>
          </div>

          {/* Home screen install prompt */}
          {showPrompt && notif.perm !== "granted" && (
            <HomeScreenPrompt onDismiss={() => setShowPrompt(false)} />
          )}

          {/* Content */}
          <div style={{ flex: 1, overflowY: "auto", marginTop: 8 }}>
            {tab === "activate" ? (
              <ActivationForm onActivate={handleActivate} notif={notif} />
            ) : (
              <Dashboard newCaseId={newCaseId} />
            )}
          </div>
        </div>
      </div>
    </>
  );
}
