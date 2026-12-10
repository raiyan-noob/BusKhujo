"use client";

import { useCallback, useEffect, useState } from "react";
import { apiClient } from "@/lib/apiClient";
import { useLocale } from "@/i18n/LocaleProvider";
import { useAuth } from "@/components/domain/AuthProvider";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { PortalContentSkeleton } from "@/components/ui/loading";

/**
 * Admin Users Governance View (search + suspend/reactivate with self-suspension safeguard).
 */
export function AdminUsersView({ initialUsers = null }) {
  const { t } = useLocale();
  const { user: currentUser } = useAuth();
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState(initialUsers || []);
  const [loading, setLoading] = useState(!initialUsers);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");

  const fetchUsers = useCallback(
    async (qStr = "") => {
      setLoading(true);
      setError("");
      try {
        const qs = qStr.trim() ? `?q=${encodeURIComponent(qStr.trim())}` : "";
        const res = await apiClient.get(`/api/v1/admin/users${qs}`);
        setUsers(res.users || []);
      } catch (err) {
        setError(err?.message || t("auth.genericError"));
      } finally {
        setLoading(false);
      }
    },
    [t]
  );

  useEffect(() => {
    if (initialUsers !== null) return;
    fetchUsers("");
  }, [initialUsers, fetchUsers]);

  async function handleToggleStatus(targetUser) {
    setBusyId(targetUser.id);
    setError("");
    const nextStatus = targetUser.status === "SUSPENDED" ? "ACTIVE" : "SUSPENDED";
    try {
      await apiClient.patch(`/api/v1/admin/users/${targetUser.id}/status`, {
        status: nextStatus,
      });
      await fetchUsers(query);
    } catch (err) {
      setError(err?.message || t("auth.genericError"));
    } finally {
      setBusyId("");
    }
  }

  return (
    <div className="space-y-5">
      <h2 className="text-xl font-bold">{t("adminOversight.usersTitle")}</h2>

      {error ? (
        <Alert variant="danger">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchUsers(query);
        }}
        className="flex gap-2"
      >
        <Input
          placeholder={t("adminOversight.userSearchPlaceholder")}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Button type="submit">{t("adminOversight.searchCta")}</Button>
      </form>

      {loading ? (
        <PortalContentSkeleton variant="table" count={4} label={t("common.loading")} />
      ) : users.length === 0 ? (
        <p className="text-sm text-[var(--text-secondary)]">{t("adminOversight.noUsers")}</p>
      ) : (
        <div className="space-y-3">
          {users.map((u) => {
            const isSelf = currentUser && String(currentUser.id) === String(u.id);
            return (
              <Card key={u.id}>
                <CardContent className="flex flex-wrap items-center justify-between gap-4 p-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{u.name || u.email}</span>
                      <Badge variant="outline">{u.role}</Badge>
                      <Badge variant={u.status === "SUSPENDED" ? "danger" : "success"}>
                        {u.status}
                      </Badge>
                    </div>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {u.email} {u.phone ? `• ${u.phone}` : ""}
                    </p>
                  </div>

                  {!isSelf ? (
                    <Button
                      size="sm"
                      variant={u.status === "SUSPENDED" ? "outline" : "destructive"}
                      disabled={busyId === u.id}
                      onClick={() => handleToggleStatus(u)}
                    >
                      {u.status === "SUSPENDED"
                        ? t("adminOversight.reactivate")
                        : t("admin.suspend")}
                    </Button>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
