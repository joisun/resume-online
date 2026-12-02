import { AdminLayout } from "@/components/AdminGuard";
import { AdminPage } from "@/pages/AdminPage";
import { HomePage } from "@/pages/HomePage";
import { NotFoundPage } from "@/pages/NotFoundPage";
import { SuperPage } from "@/pages/SuperPage";
import { UsersPage } from "@/pages/UsersPage";
import { VisitorsPage } from "@/pages/VisitorsPage";
import { sendLeaveBeacon } from "@/utils/api";
import { useEffect } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";

export function App() {
  useEffect(() => {
    const pingActive = () => {
      const uuid = sessionStorage.getItem("access_id");
      if (uuid) {
        sendLeaveBeacon(uuid);
      }
    };

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        pingActive();
      }
    }, 15_000);

    const handleVisibility = () => {
      if (document.visibilityState === "hidden") {
        pingActive();
      }
    };

    window.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("pagehide", pingActive);
    window.addEventListener("beforeunload", pingActive);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("pagehide", pingActive);
      window.removeEventListener("beforeunload", pingActive);
    };
  }, []);

  return (
    <>
      <Toaster position="top-right" richColors closeButton />
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route element={<AdminLayout />}>
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/super" element={<SuperPage />} />
            <Route path="/visitors" element={<VisitorsPage />} />
            <Route path="/users" element={<UsersPage />} />
          </Route>
          <Route path="/:username" element={<HomePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </BrowserRouter>
    </>
  );
}

export default App;
