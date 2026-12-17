"use client";
import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  Building2,
  ReceiptText,
  ShoppingBag,
  BookOpen,
  ChartNoAxesCombined,
  LogOut,
  Plus,
  ArrowUpRight,
  ShieldCheck,
} from "lucide-react";
import { sum, totals, type Company, type Doc, type Action } from "@/lib/books";
import { Editor, Detail, fr, fresh, money, today } from "./documents";
import { Table, Reports, Assets } from "./reports";
import {url,key} from "@/lib/supabase-public";
const auth =
  url && key
    ? createClient(url, key, {
        auth: { persistSession: false, detectSessionInUrl: false },
      }).auth
    : null;
const menu = [
  "Factures",
  "Achats",
  "Comptabilité",
  "Immobilisations",
  "Sociétés",
];
const icons = [
  ReceiptText,
  ShoppingBag,
  BookOpen,
  ChartNoAxesCombined,
  Building2,
];
type State = { companies: Company[]; revision: number };
function status(d: Doc) {
  const t = totals(d);
  return !d.number
    ? "Brouillon"
    : d.voidDate
      ? "Annulée"
      : !t.left
        ? "Payée"
        : d.due < today()
          ? "En retard"
          : t.paid
            ? "Partielle"
            : "En attente";
}
export default function Page() {
  const [state, set] = useState<State>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [index, choose] = useState(0),
    [page, show] = useState(0),
    [doc, open] = useState<Doc>(),
    [query, search] = useState(""),
    [filter, filterBy] = useState(""),
    [editing, edit] = useState(false);
  function go(p: number) {
    show(p);
    open(undefined);
    search("");
    filterBy("");
    warn("");
    edit(false);
  }
  useEffect(() => {
    if (!state) return;
    let timer: ReturnType<typeof setTimeout>;
    const reset = () => {
      clearTimeout(timer);
      timer = setTimeout(() => window.location.reload(), 30 * 60 * 1000);
    };
    reset();
    window.addEventListener("keydown", reset);
    window.addEventListener("click", reset);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("keydown", reset);
      window.removeEventListener("click", reset);
    };
  }, [state]);
  async function request(action?: Action, credentials?: FormData) {
    if (!auth || busy) return false;
    wait(true);
    warn("");
    try {
      if (credentials) {
        const { error } = await auth.signInWithPassword({
          email: String(credentials.get("email")).trim(),
          password: String(credentials.get("password")),
        });
        if (error)
          throw Error("Connexion impossible. Vérifiez vos identifiants.");
      }
      const token = (await auth.getSession()).data.session?.access_token;
      if (!token) throw Error("Session expirée. Reconnectez-vous.");
      const res = await fetch("/api/books", {
        method: "POST",
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(
          action
            ? { action, index, revision: state?.revision }
            : { read: true },
        ),
      });
      const data = await res.json();
      if (!res.ok) throw Error(data.message || "Enregistrement impossible.");
      set(data);
      if (action?.type === "create") {
        choose(data.companies.length - 1);
        go(0);
      }
      if (action?.type === "edit") edit(false);
      if (!data.companies.length) go(4);
      return true;
    } catch (e) {
      warn(
        e instanceof Error
          ? e.message
          : "Erreur réseau. Vérifiez les dossiers avant de réessayer.",
      );
      return false;
    } finally {
      wait(false);
    }
  }
  const brand = (
    <div className="brand">
      <span>
        <ChartNoAxesCombined />
      </span>
      OMA Compta
    </div>
  );
  const alert = error && <div role="alert">{error}</div>;
  if (!state)
    return (
      <main className="login">
        <article>
          {brand}
          <div className="pitch">
            <small>SÉNÉGAL &nbsp; / &nbsp; SYSCOHADA</small>
            <h1>
              Votre espace
              <br />
              comptable.
            </h1>
            <p>Facturation, règlements et comptabilité en francs CFA.</p>
          </div>
          <small>DAKAR &nbsp; • &nbsp; XOF</small>
        </article>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void request(undefined, new FormData(e.currentTarget));
          }}
        >
          <ShieldCheck size={34} color="#08765f" />
          <h2>Connexion</h2>
          <p>Utilisez votre compte professionnel.</p>
          <label>
            Adresse e-mail
            <input type="email" name="email" autoComplete="username" required />
          </label>
          <label>
            Mot de passe
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </label>
          {alert}
          <button className="w-full" disabled={!auth || busy}>
            {busy ? "Connexion…" : "Se connecter"}
            <ArrowUpRight size={18} />
          </button>
          {!auth && (
            <p role="alert">
              Connexion indisponible. Configuration Supabase requise.
            </p>
          )}
          <p>Déconnexion après 30 minutes d’inactivité ou au rechargement.</p>
        </form>
      </main>
    );
  const c = state.companies[index],
    purchase = page === 1;
  const docs = c?.docs.filter((d) => d.purchase === purchase).reverse() ?? [];
  const issued = docs.filter((d) => d.number && !d.voidDate);
  const current = c?.docs.find((d) => d.id === doc?.id);
  const profile = editing ? c?.profile : undefined;
  return (
    <fieldset disabled={busy}>
      {busy && (
        <div className="fixed top-0 right-0 bg-white p-3 z-50">
          Synchronisation…
        </div>
      )}
      <div className="shell">
        <aside className="hide">
          {brand}
          {c && (
            <select
              aria-label="Dossier"
              value={index}
              onChange={(e) => {
                choose(+e.target.value);
                go(0);
              }}
            >
              {state.companies.map((x, i) => (
                <option key={i} value={i}>
                  {x.profile.name}
                </option>
              ))}
            </select>
          )}
          <nav>
            {menu.map((m, i) => {
              const Icon = icons[i];
              return (
                <button
                  key={m}
                  disabled={!c && i !== 4}
                  className={i === page ? "active" : ""}
                  onClick={() => go(i)}
                >
                  <Icon size={18} />
                  {m}
                </button>
              );
            })}
          </nav>
          <button
            onClick={async () => {
              await auth?.signOut({ scope: "local" });
              location.reload();
            }}
          >
            <LogOut size={18} />
            Déconnexion
          </button>
        </aside>
        <main>
          {page >= 2 && (
            <div className="hidden print:block">
              <h2>
                {c?.profile.name} · {menu[page]}
              </h2>
              <p>NINEA {c?.profile.ninea}</p>
            </div>
          )}
          <header className="bar hide">
            <div>
              <small>
                {c?.profile.name ?? "PREMIERS PAS"} &nbsp; / &nbsp; XOF
              </small>
              <h1>{menu[page]}</h1>
            </div>
            {c && page < 2 && !doc && (
              <button onClick={() => open(fresh(c, purchase))}>
                <Plus size={18} />
                {purchase ? "Nouvel achat" : "Nouvelle facture"}
              </button>
            )}
            {c && page >= 2 && page < 4 && (
              <button onClick={() => window.print()}>Imprimer / PDF</button>
            )}
          </header>
          {alert}
          {page === 4 && (
            <>
              {c && (
                <section>
                  <h2>{c.profile.name}</h2>
                  <p>
                    {c.profile.address} · NINEA {c.profile.ninea}
                  </p>
                  <div className="bar">
                    <button className="soft" onClick={() => edit(!editing)}>
                      {editing ? "Ajouter une société" : "Modifier la société"}
                    </button>
                    <button
                      onClick={() => {
                        const link = document.createElement("a");
                        link.href = URL.createObjectURL(
                          new Blob(
                            [
                              JSON.stringify({
                                version: 1,
                                companies: state.companies,
                              }),
                            ],
                            { type: "application/json" },
                          ),
                        );
                        link.download = "oma-" + today() + ".json";
                        link.click();
                        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                      }}
                    >
                      Exporter tous les dossiers
                    </button>
                  </div>
                </section>
              )}
              <form
                key={String(editing) + index}
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void request({
                    type: editing ? "edit" : "create",
                    profile: Object.fromEntries(f) as Company["profile"],
                  });
                }}
              >
                <h2>
                  {editing
                    ? "Modifier les coordonnées"
                    : c
                      ? "Ajouter une société"
                      : "Créez votre première société"}
                </h2>
                <p>Les coordonnées apparaîtront sur les nouvelles factures.</p>
                <div className="grid2">
                  {(
                    ["name", "address", "ninea", "rccm", "contact"] as const
                  ).map((k, i) => (
                    <label key={k}>
                      {
                        [
                          "Raison sociale",
                          "Adresse complète",
                          "NINEA",
                          "RCCM (si applicable)",
                          "Téléphone ou e-mail",
                        ][i]
                      }
                      <input
                        name={k}
                        required={i < 3}
                        defaultValue={profile?.[k]}
                      />
                    </label>
                  ))}
                  <label>
                    Régime
                    <select
                      required
                      name="regime"
                      defaultValue={profile?.regime ?? ""}
                    >
                      <option value="">Sélectionner</option>
                      <option>TVA</option>
                      <option>CGU</option>
                      <option>Sans TVA</option>
                    </select>
                  </label>
                </div>
                <button>{editing ? "Enregistrer" : "Créer la société"}</button>
              </form>
            </>
          )}
          {c && page === 2 && <Reports c={c} save={request} />}
          {c && page === 3 && <Assets c={c} save={request} />}
          {c &&
            page < 2 &&
            (doc ? (
              current?.number ? (
                <Detail
                  d={current}
                  close={() => open(undefined)}
                  save={request}
                />
              ) : (
                <Editor
                  initial={doc}
                  c={c}
                  save={request}
                  close={() => open(undefined)}
                />
              )
            ) : (
              <>
                <div className="stats">
                  {[
                    purchase ? "Achats validés" : "Total facturé",
                    purchase ? "Décaissé" : "Encaissé",
                    "Reste dû",
                    "En retard",
                  ].map((label, i) => (
                    <div key={label}>
                      <p>{label}</p>
                      <strong>
                        {money(
                          sum(
                            issued.map((d) => {
                              const t = totals(d);
                              return [
                                t.gross,
                                t.paid,
                                t.left,
                                d.due < today() ? t.left : 0,
                              ][i];
                            }),
                          ),
                        )}
                      </strong>
                    </div>
                  ))}
                </div>
                <section>
                  <div className="bar">
                    <input
                      aria-label="Recherche"
                      placeholder="Rechercher un nom ou un numéro"
                      value={query}
                      onChange={(e) => search(e.target.value)}
                    />
                    <select
                      value={filter}
                      onChange={(e) => filterBy(e.target.value)}
                    >
                      <option value="">Tous les statuts</option>
                      {[
                        "Brouillon",
                        "En attente",
                        "Partielle",
                        "Payée",
                        "En retard",
                        "Annulée",
                      ].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </div>
                  <Table
                    headers={[
                      "N°",
                      purchase ? "Fournisseur" : "Client",
                      "Date",
                      "Échéance",
                      "Total",
                      "Reste dû",
                      "Statut",
                    ]}
                    rows={docs
                      .filter(
                        (d) =>
                          (!filter || status(d) === filter) &&
                          [d.number, d.party.name, d.supplierRef]
                            .join(" ")
                            .toLowerCase()
                            .includes(query.toLowerCase()),
                      )
                      .map((d) => [
                        <button
                          className="soft"
                          key={d.id}
                          onClick={() => open(d)}
                        >
                          {d.number || "Reprendre"}
                        </button>,
                        d.party.name,
                        fr(d.date),
                        fr(d.due),
                        money(totals(d).gross),
                        d.number ? money(totals(d).left) : "—",
                        <span className="badge" key={d.id}>
                          {status(d)}
                        </span>,
                      ])}
                  />
                </section>
              </>
            ))}
        </main>
      </div>
    </fieldset>
  );
}
