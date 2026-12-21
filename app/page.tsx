"use client";
import { Business } from "./business";
import { Audit } from "./audit";
import { StartGuide } from "./start";
import { Defaults, History } from "./workflow";
import { Treasury } from "./treasury";
import { AutoBackup } from "./automatic";
import { ServerCopies } from "./server-copies";
import { Backup } from "./backup";
import { Security } from "./security";
import Image from "next/image";
import { useState, useEffect } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  LayoutDashboard,
  Wallet,
  FileChartColumn,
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
import {
  adjustments,
  status as paymentStatus,
  sum,
  totals,
  type Company,
  type Doc,
  type Action,
} from "@/lib/books";
import { Workspace } from "./workspace";
import { Editor, Detail, fr, fresh, money, today } from "./documents";
import { Table, Reports, Assets } from "./reports";
import { url, key } from "@/lib/supabase-public";
const auth =
  url && key
    ? createClient(url, key, {
        auth: { persistSession: false, detectSessionInUrl: false },
      }).auth
    : null;
const backupToken = async () =>
  (await auth?.getSession())?.data.session?.access_token;
const menu = [
  "Factures",
  "Factures fournisseurs",
  "Journal",
  "Immobilisations",
  "Paramètres et sociétés",
  "États financiers",
  "Fiscalité",
  "Archives",
  "Tableau de bord",
  "Clients",
  "Fournisseurs",
  "Devis",
  "Pro forma",
  "Avoirs",
  "Relances",
  "Banque",
  "Caisse",
  "Rapprochement bancaire",
  "Plan comptable",
  "Grand livre",
  "Balance",
  "Historique",
];
const groups = [
  { label: "Tableau de bord", icon: LayoutDashboard, pages: [8] },
  { label: "Ventes", icon: ReceiptText, pages: [0, 9, 11, 12, 13, 14] },
  { label: "Achats", icon: ShoppingBag, pages: [1, 10] },
  { label: "Trésorerie", icon: Wallet, pages: [15, 16, 17] },
  { label: "Comptabilité", icon: BookOpen, pages: [2, 19, 20, 18] },
  { label: "Immobilisations", icon: ChartNoAxesCombined, pages: [3] },
  { label: "États financiers", icon: FileChartColumn, pages: [5] },
  { label: "Fiscalité", icon: ReceiptText, pages: [6] },
  { label: "Archives", icon: ShieldCheck, pages: [7, 21] },
  { label: "Paramètres et sociétés", icon: Building2, pages: [4] },
];
type State = { companies: Company[]; revision: number };
function status(d: Doc) {
  return paymentStatus(d, today());
}
export default function Page() {
  const [factor, challenge] = useState<string>();
  const [owner, setOwner] = useState("");
  const [guideTarget, targetGuide] = useState("");
  useEffect(() => {
    if (!guideTarget) return;
    const panel = document.getElementById("initial-series");
    if (guideTarget === "series" && panel instanceof HTMLDetailsElement)
      panel.open = true;
    const field =
      guideTarget === "series"
        ? panel?.querySelector("summary")
        : document.querySelector<HTMLElement>(
            `#company-profile [name="${guideTarget}"]`,
          );
    field?.focus({ preventScroll: true });
    field?.scrollIntoView({ block: "center" });
  }, [guideTarget]);
  const [useSojif, brandCompany] = useState(false);
  const [state, set] = useState<State>(),
    [busy, wait] = useState(false),
    [error, warn] = useState(""),
    [index, choose] = useState(0),
    [page, show] = useState(0),
    [doc, open] = useState<Doc>(),
    [query, search] = useState(""),
    [filter, filterBy] = useState(""),
    [editing, edit] = useState(false);
  const group = groups.find((g) => g.pages.includes(page))!;
  function go(p: number) {
    targetGuide("");
    show(p);
    open(undefined);
    search("");
    filterBy("");
    warn("");
    edit(false);
    brandCompany(false);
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
        if (factor) {
          const { error } = await auth.mfa.challengeAndVerify({
            factorId: factor,
            code: String(credentials.get("code")),
          });
          if (error)
            throw Error(
              "Code incorrect ou expiré. Réessayez avec un nouveau code.",
            );
          challenge(undefined);
        } else {
          const { data, error } = await auth.signInWithPassword({
            email: String(credentials.get("email")).trim(),
            password: String(credentials.get("password")),
          });
          if (error)
            throw Error("Connexion impossible. Vérifiez vos identifiants.");
          const verified = data.user?.factors?.find(
            (x) => x.status === "verified" && x.factor_type === "totp",
          );
          if (verified) {
            challenge(verified.id);
            return false;
          }
        }
      }
      const session = (await auth.getSession()).data.session;
      if (!session) throw Error("Session expirée. Reconnectez-vous.");
      const token = session.access_token;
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
      if (res.status === 401 || res.status === 403) {
        set(undefined);
        go(8);
      }
      if (!res.ok) throw Error(data.message || "Enregistrement impossible.");
      setOwner(session.user.id);
      if (data.backupWarning)
        warn(
          "Justificatif enregistré. Lancez une sauvegarde serveur dans Paramètres et sociétés pour compléter la copie.",
        );
      set(data);
      if (!action || action.type === "removeEmpty") {
        choose(0);
        go(8);
      }
      if (action?.type === "save") {
        filterBy("");
        search("");
      }
      if (action?.type === "discard") open(undefined);

      if (action?.type === "create") {
        choose(data.companies.length - 1);
        go(8);
      }
      if (action?.type === "edit") edit(false);
      if (
        guideTarget &&
        (action?.type === "edit" || action?.type === "opening")
      )
        go(8);
      if (!data.companies.length) {
        go(4);
        if (credentials) brandCompany(true);
      }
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
  const fetchFile = async (hash: string) => {
    const token = (await auth?.getSession())?.data.session?.access_token;
    const r = await fetch("/api/books", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ download: hash }),
    });
    if (!r.ok) throw Error();
    return (await r.json()).content;
  };
  const brand = (
    <div className="brand">
      <span className="mark" aria-hidden="true" />
      SOJIF Compta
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
          <div className="address">
            <strong>SOJIF Consulting · Dakar, Sénégal</strong>
            <br />
            +221 71 161 54 76 · contact@sojifconsulting.com
            <br />
            <a href="https://www.sojifconsulting.com/fr">
              www.sojifconsulting.com
            </a>
          </div>
        </article>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void request(undefined, new FormData(e.currentTarget));
          }}
        >
          <ShieldCheck size={34} color="#1e40af" />
          <h2>Connexion</h2>
          {factor ? (
            <>
              <label>
                Code de votre application d’authentification
                <input
                  name="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  required
                />
              </label>
              <button
                type="button"
                className="soft"
                onClick={() => location.reload()}
              >
                Recommencer
              </button>
            </>
          ) : (
            <>
              <p>Utilisez votre compte professionnel.</p>
              <label>
                Adresse e-mail
                <input
                  type="email"
                  name="email"
                  autoComplete="username"
                  required
                />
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
            </>
          )}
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

  const current = c?.docs.find((d) => d.id === doc?.id);
  const profile = editing
    ? c?.profile
    : useSojif
      ? {
          name: "SOJIF Consulting",
          address: "Dakar, Sénégal",
          contact: "contact@sojifconsulting.com · +221 71 161 54 76",
          sojif: true,
          ninea: "",
          rccm: "",
          regime: "",
        }
      : undefined;
  const leave = () =>
    !doc ||
    !!current?.number ||
    confirm("Quitter le brouillon sans enregistrer les changements ?");
  const visibleDocs = docs.filter((d) =>
    [d.number, d.party.name, d.party.ninea, d.supplierRef]
      .join(" ")
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  const selection = visibleDocs.filter(
    (d) =>
      !filter ||
      status(d) === filter ||
      (filter === "Partielle" &&
        !!d.number &&
        totals(d).paid > 0 &&
        totals(d).left > 0),
  );
  const active = visibleDocs.filter((d) => d.number && !d.voidDate);
  const visibleDue = sum(active.map((d) => Math.max(0, totals(d).left)));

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
                if (!leave()) return;
                choose(+e.target.value);
                go(8);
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
            {groups.map((g) => {
              const Icon = g.icon;
              return (
                <button
                  key={g.label}
                  disabled={!c && g.pages[0] !== 4}
                  className={group === g ? "active" : ""}
                  aria-current={group === g ? "page" : undefined}
                  onClick={() => {
                    if (leave()) go(g.pages[0]);
                  }}
                >
                  <Icon size={18} />
                  {g.label}
                </button>
              );
            })}
          </nav>
          <button
            disabled={!!doc}
            onClick={() => {
              if (
                confirm(
                  "Recharger les dossiers depuis le serveur ? Les saisies non enregistrées seront perdues.",
                )
              )
                void request();
            }}
          >
            Actualiser les dossiers
          </button>
          <button
            onClick={async () => {
              if (!leave()) return;
              await auth?.signOut({ scope: "local" });
              location.reload();
            }}
          >
            <LogOut size={18} />
            Déconnexion
          </button>
        </aside>
        <main key={index}>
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
            {c && page >= 2 && page !== 4 && (
              <button onClick={() => window.print()}>Imprimer / PDF</button>
            )}
          </header>
          {c && group.pages.length > 1 && (
            <div className="subnav hide">
              {group.pages.map((p) => (
                <button
                  key={p}
                  className={p === page ? "" : "soft"}
                  onClick={() => {
                    if (leave()) go(p);
                  }}
                >
                  {menu[p]}
                </button>
              ))}
            </div>
          )}
          {alert}
          {c && (
            <div className="bar hide">
              <button
                className="soft"
                onClick={async () => {
                  try {
                    await (await import("./excel")).exportBooks(c);
                  } catch {
                    window.alert(
                      "Export impossible. Vérifiez la connexion puis réessayez.",
                    );
                  }
                }}
              >
                Exporter le dossier Excel
              </button>
            </div>
          )}
          {c && page === 8 && (
            <StartGuide
              key={index}
              c={c}
              edit={(field) => {
                go(4);
                edit(true);
                targetGuide(field);
              }}
              opening={() => {
                go(5);
                targetGuide("series");
              }}
              prepare={(draft) => {
                go(0);
                if (draft) open(draft);
                else if (c.docs.some((d) => !d.purchase && !d.number))
                  filterBy("Brouillon");
                else open(fresh(c, false));
              }}
            />
          )}
          {c && ((page >= 8 && page <= 14) || page === 18) && (
            <Business
              key={index + "-" + page}
              page={page}
              c={c}
              save={request}
              visit={(p, d) => {
                go(p);
                open(d);
              }}
            />
          )}
          {c && page >= 15 && page <= 17 && (
            <Treasury
              key={index + "-" + page}
              c={c}
              page={page}
              save={request}
            />
          )}
          {c && page === 21 && (
            <Audit
              key={state.revision}
              token={async () =>
                (await auth?.getSession())?.data.session?.access_token
              }
            />
          )}
          {c && page === 21 && (
            <History
              key={index}
              c={c}
              visit={(d) => {
                go(d.purchase ? 1 : 0);
                open(d);
              }}
            />
          )}
          {c && page === 4 && (
            <Defaults
              key={index + "-" + c.profile.ninea}
              c={c}
              save={request}
            />
          )}
          {c && (page === 4 || page === 8) && (
            <ServerCopies
              key={owner + "-" + page + "-" + state.revision}
              revision={state.revision}
              token={backupToken}
              setup={page === 8 ? () => go(4) : undefined}
            />
          )}
          <AutoBackup
            key={owner}
            owner={owner}
            state={state}
            fetchFile={fetchFile}
            visible={page === 4}
            setup={page === 8 ? () => go(4) : undefined}
          />
          {page === 4 && (
            <>
              {auth && <Security auth={auth} />}
              <Backup state={state} fetchFile={fetchFile} />
              {c && (
                <section>
                  <h2>{c.profile.name}</h2>
                  {c.profile.sojif && (
                    <div className="issuer">
                      <Image
                        src="/sojif-mark.svg"
                        unoptimized
                        width={54}
                        height={54}
                        alt="Logo SOJIF Consulting"
                      />
                      <span>
                        Logo et site SOJIF activés sur les nouvelles factures
                      </span>
                    </div>
                  )}
                  <p>
                    {c.profile.address} · NINEA {c.profile.ninea}
                  </p>
                  <div className="bar">
                    <button
                      className="soft"
                      onClick={() => {
                        brandCompany(false);
                        edit(!editing);
                      }}
                    >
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
                        link.download = "sojif-" + today() + ".json";
                        link.click();
                        setTimeout(() => URL.revokeObjectURL(link.href), 1000);
                      }}
                    >
                      Exporter en JSON non chiffré (sans fichiers)
                    </button>
                    {!c.offers?.length &&
                      !c.contacts?.length &&
                      !c.statements?.length &&
                      !c.opening &&
                      !c.advances?.length &&
                      !c.accounts &&
                      !c.yearInfo?.length &&
                      !c.fiscal?.length &&
                      !c.evidence?.length &&
                      !c.docs.length &&
                      !c.entries.length &&
                      !c.assets.length && (
                        <button
                          className="soft"
                          onClick={() => {
                            if (
                              confirm(
                                "Supprimer le dossier vide " +
                                  c.profile.name +
                                  " ?",
                              )
                            )
                              void request({ type: "removeEmpty" });
                          }}
                        >
                          Supprimer ce dossier vide
                        </button>
                      )}
                  </div>
                </section>
              )}
              <form
                id="company-profile"
                key={
                  String(editing) + index + String(useSojif) + state.revision
                }
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  if (
                    editing &&
                    c &&
                    c.profile.regime !== f.get("regime") &&
                    !confirm(
                      "Changer de régime ? Le mode de facturation et sa justification seront à reconfirmer. Revoyez la TVA des brouillons, devis et pro forma. Les pièces validées restent inchangées.",
                    )
                  )
                    return;
                  void request({
                    type: editing ? "edit" : "create",
                    profile: {
                      ...Object.fromEntries(f),
                      sojif: f.has("sojif"),
                    } as Company["profile"],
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
                {!editing && (
                  <button
                    type="button"
                    className="soft"
                    onClick={() => {
                      if (confirm("Remplacer les champs du formulaire ?"))
                        brandCompany(!useSojif);
                    }}
                  >
                    {useSojif
                      ? "Vider le formulaire"
                      : "Préremplir avec SOJIF Consulting"}
                  </button>
                )}
                {useSojif && !editing && (
                  <>
                    <div className="issuer">
                      <Image
                        src="/sojif-mark.svg"
                        unoptimized
                        width={54}
                        height={54}
                        alt="Logo SOJIF Consulting"
                      />
                      <a
                        href="https://www.sojifconsulting.com/fr/contact"
                        target="_blank"
                        rel="noreferrer"
                      >
                        www.sojifconsulting.com
                      </a>
                    </div>
                    <p>
                      Vérifiez la raison sociale, complétez l’adresse du siège
                      et renseignez le NINEA, le régime fiscal et le RCCM si
                      applicable.
                    </p>
                  </>
                )}
                <label className="logoOption">
                  <input
                    type="checkbox"
                    name="sojif"
                    defaultChecked={profile?.sojif}
                  />
                  {editing
                    ? "Logo et site SOJIF sur les factures de ce dossier"
                    : "Logo et site SOJIF sur les factures de la nouvelle société"}
                </label>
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
                <h3>Vérification avant la première facture</h3>
                <p>
                  Vérifiez l’identité, le régime, les taxes applicables et la
                  série de factures sur les pièces du cabinet. L’application ne
                  transmet aucune facture à la DGID.
                </p>
                <label>
                  Mode de facturation vérifié
                  <select
                    name="invoicing"
                    defaultValue={
                      editing ? (c?.profile.invoicing ?? "pending") : "pending"
                    }
                  >
                    <option value="pending">
                      À confirmer · brouillons uniquement pour les ventes
                    </option>
                    <option value="external">
                      Circuit externe confirmé · suivre les récépissés
                    </option>
                    <option value="local">
                      Facturation locale autorisée selon les justificatifs
                    </option>
                  </select>
                </label>
                <label>
                  Référence et date de la vérification fiscale
                  <input
                    name="fiscalBasis"
                    defaultValue={editing ? c?.profile.fiscalBasis : ""}
                  />
                </label>
                <button>{editing ? "Enregistrer" : "Créer la société"}</button>
                {guideTarget && editing && (
                  <button className="soft" type="button" onClick={() => go(8)}>
                    Retour au guide sans enregistrer
                  </button>
                )}
              </form>
            </>
          )}
          {c && page >= 5 && page <= 7 && (
            <Workspace
              key={index + "-" + page}
              c={c}
              page={page}
              save={request}
              fetchFile={fetchFile}
              bytes={new TextEncoder().encode(JSON.stringify(state)).length}
            />
          )}
          {c && [2, 19, 20].includes(page) && (
            <Reports key={page} page={page} c={c} save={request} />
          )}
          {c && page === 3 && <Assets c={c} save={request} />}
          {c &&
            page < 2 &&
            (doc ? (
              current?.number ? (
                <Detail
                  copy={() =>
                    open({
                      ...fresh(c, purchase),
                      party: current.party,
                      account: current.account,
                      lines: current.lines,
                      ...(current.issuer.regime === c.profile.regime
                        ? { rate: current.rate, exemption: current.exemption }
                        : {}),
                      note: current.note,
                    })
                  }
                  d={current}
                  close={() => open(undefined)}
                  save={request}
                />
              ) : (
                <Editor
                  existing={!!current}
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
                    purchase ? "Achats validés" : "Facturé net d’avoirs",
                    purchase ? "Décaissé" : "Encaissé",
                    "Reste dû",
                    "En retard",
                  ].map((label, i) => (
                    <div key={label}>
                      <p>{label}</p>
                      <strong>
                        {money(
                          sum(
                            active.map((d) => {
                              const t = totals(d);
                              return [
                                t.gross - adjustments(d).credited,
                                adjustments(d).cash,
                                Math.max(0, t.left),
                                d.due < today() ? Math.max(0, t.left) : 0,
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
                      placeholder="Nom, NINEA ou numéro"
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
                        "À rembourser",
                        "Avoir total",
                      ].map((v) => (
                        <option key={v} value={v}>
                          {v === "Brouillon"
                            ? "Brouillons · en cours"
                            : v === "Partielle"
                              ? "Partielles, même en retard"
                              : v}
                        </option>
                      ))}
                    </select>
                  </div>
                  {query.trim() && (
                    <p>
                      {active.length} pièce(s) validée(s) pour cette recherche ·{" "}
                      {visibleDue
                        ? "Solde dû " + money(visibleDue)
                        : active.length
                          ? active.some((d) => totals(d).left < 0)
                            ? "Remboursement à effectuer"
                            : "Tout est réglé"
                          : "Aucune pièce validée"}{" "}
                      · Tous statuts confondus
                    </p>
                  )}
                  <Table
                    headers={[
                      "N°",
                      purchase ? "Fournisseur" : "Client",
                      "Date",
                      "Échéance",
                      "Total",
                      purchase ? "Décaissé" : "Encaissé",
                      "Reste dû",
                      "Statut",
                    ]}
                    rows={selection.map((d) => [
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
                      money(totals(d).gross - adjustments(d).credited),
                      d.number ? money(adjustments(d).cash) : "—",
                      d.number ? money(Math.abs(totals(d).left)) : "—",
                      <span className="badge" data-state={status(d)} key={d.id}>
                        {status(d)}
                        {status(d) === "En retard" && !!totals(d).paid
                          ? " · partielle"
                          : ""}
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
