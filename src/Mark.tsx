import { useEffect, useState } from "react";
export function Mark() {
  return (
    <svg
      width="34"
      height="34"
      viewBox="0 0 64 64"
      aria-hidden="true"
      className="mark"
    >
      <g
        strokeWidth="5"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      >
        <path d="M32 32 23 17Q19 9 29 9H36Q45 9 41 17L32 32" stroke="#8ab0ff" />
        <path
          d="M32 32 15 32Q5 32 10 41L15 49Q20 57 25 49L32 32"
          stroke="#60d0bc"
        />
        <path
          d="M32 32 49 32Q59 32 54 41L49 49Q44 57 39 49L32 32"
          stroke="#f98a6f"
        />
      </g>
    </svg>
  );
}
export function Opening() {
  const [show, setShow] = useState(
    () =>
      !matchMedia("(prefers-reduced-motion: reduce)").matches &&
      !sessionStorage.getItem("pactmesh-open"),
  );
  useEffect(() => {
    if (!show) return;
    sessionStorage.setItem("pactmesh-open", "true");
    const timer = setTimeout(() => setShow(false), 1150);
    const skip = () => setShow(false);
    window.addEventListener("keydown", skip);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", skip);
    };
  }, [show]);
  return show ? (
    <button
      className="opening"
      onClick={() => setShow(false)}
      aria-label="Skip opening"
    >
      <Mark />
      PactMesh<small>Skip</small>
    </button>
  ) : null;
}
