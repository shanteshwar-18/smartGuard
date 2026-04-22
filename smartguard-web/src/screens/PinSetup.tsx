import { useState } from "react";
import { useNavigate } from "react-router-dom";
import "./PinSetup.css";

export default function PinSetup() {
  const [pin, setPin] = useState<string>("");
  const [confirmPin, setConfirmPin] = useState<string>("");
  const [isConfirming, setIsConfirming] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [shake, setShake] = useState(false);
  const navigate = useNavigate();

  const handlePress = (digit: string) => {
    if (error) setError(""); // clear error on next tap
    const current = isConfirming ? confirmPin : pin;
    if (current.length < 4) {
      const updated = current + digit;
      if (isConfirming) {
        setConfirmPin(updated);
        if (updated.length === 4) {
          verify(updated);
        }
      } else {
        setPin(updated);
        if (updated.length === 4) {
          setTimeout(() => setIsConfirming(true), 200);
        }
      }
    }
  };

  const handleBackspace = () => {
    if (isConfirming) {
      setConfirmPin(confirmPin.slice(0, -1));
    } else {
      setPin(pin.slice(0, -1));
    }
  };

  const verify = (finalConfirmPin: string) => {
    if (pin === finalConfirmPin) {
      localStorage.setItem("garage_pin", pin);
      navigate("/");
    } else {
      setError("PINs do not match");
      setShake(true);
      setTimeout(() => setShake(false), 500);
      setTimeout(() => {
        setPin("");
        setConfirmPin("");
        setIsConfirming(false);
      }, 500);
    }
  };

  const displayPin = isConfirming ? confirmPin : pin;

  return (
    <div className="pin-container">
      <h1 className="pin-title">{isConfirming ? "Confirm PIN" : "Set Your Security PIN"}</h1>
      <p className="pin-subtitle">This PIN will be required to open or close the garage</p>

      <div className={`pin-dots ${shake ? "shake" : ""}`}>
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className={`pin-dot ${displayPin.length > i ? "filled" : ""}`} />
        ))}
      </div>

      {error && <p className="pin-error">{error}</p>}

      <div className="numpad-grid">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
          <button key={num} onClick={() => handlePress(num.toString())} className="numpad-btn">
            {num}
          </button>
        ))}
        <div className="numpad-empty"></div>
        <button onClick={() => handlePress("0")} className="numpad-btn">0</button>
        <button onClick={handleBackspace} className="numpad-btn backspace">⌫</button>
      </div>
    </div>
  );
}
