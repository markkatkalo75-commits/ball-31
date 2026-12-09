import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./style.css";

const tg = window.Telegram?.WebApp;
tg?.ready();
tg?.expand();
tg?.setHeaderColor?.("#F7F9FD");
tg?.setBackgroundColor?.("#F7F9FD");

createRoot(document.getElementById("root")).render(<App />);
