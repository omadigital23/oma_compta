import { CircleCheck, Circle, BookOpen } from "lucide-react";
import type { Company, Doc } from "@/lib/books";
import { invoiceChecks, setupChecks, series } from "@/lib/start";

function Tick({ done }: { done: boolean }) {
  const Icon = done ? CircleCheck : Circle;
  return (
    <span className={done ? "tick complete" : "tick"}>
      <Icon size={19} aria-hidden="true" />
      <span className="sr-only">{done ? "Renseigné. " : "À compléter. "}</span>
    </span>
  );
}

export function StartGuide({
  c,
  edit,
  opening,
  prepare,
}: {
  c: Company;
  edit: (field: string) => void;
  opening: () => void;
  prepare: (draft?: Doc) => void;
}) {
  const checks = setupChecks(c),
    count = checks.filter((x) => x.done).length;
  const { issued, next, canOpen } = series(c);
  const drafts = c.docs.filter((d) => !d.number && !d.purchase);
  return (
    <section className="startup hide">
      <details open={!issued}>
        <summary>
          <BookOpen size={20} aria-hidden="true" /> Guide de démarrage{" "}
          <span>
            {issued
              ? "Première facture émise"
              : count + " / " + checks.length + " rubriques renseignées"}
          </span>
        </summary>
        <h2>Avant votre première facture</h2>
        <p>
          Les coches suivent les données enregistrées pour {c.profile.name}.
          Elles indiquent les champs remplis. Vérifiez leur exactitude sur vos
          documents officiels.
        </p>
        <progress
          aria-label="Rubriques renseignées"
          value={count}
          max={checks.length}
        />
        <ul>
          {checks.map((x) => (
            <li key={x.field}>
              <Tick done={x.done} />
              <div>
                <strong>{x.title}</strong>
                <p>{x.help}</p>
              </div>
              <button
                className="soft"
                aria-label={(x.done ? "Revoir" : "Compléter") + " · " + x.title}
                onClick={() => edit(x.field)}
              >
                {x.done ? "Revoir" : "Compléter"}
              </button>
            </li>
          ))}
        </ul>
        <div className="series-info">
          <strong>Prochain numéro prévu · {next}</strong>
          <p>
            {canOpen
              ? "Première série ? Gardez ce numéro. Si vous facturiez déjà ailleurs, réglez la suite de votre série avant tout brouillon ou écriture. La reprise est définitive."
              : c.opening
                ? "La série suit le numéro de départ enregistré lors de la reprise."
                : "La reprise initiale nécessite un dossier vide. Si le numéro prévu ne correspond pas à votre série, vérifiez-le avant de valider."}
          </p>
          {canOpen && (
            <button className="soft" onClick={opening}>
              Reprendre une série existante
            </button>
          )}
        </div>
        <p>
          {count < checks.length
            ? "Vous pouvez préparer un brouillon. Complétez la fiche avant de valider."
            : "Relisez le client, les dates, les lignes et le traitement de la TVA avant la validation définitive."}
        </p>
        <button
          onClick={() => prepare(drafts.length === 1 ? drafts[0] : undefined)}
        >
          {drafts.length === 1
            ? "Reprendre le brouillon"
            : drafts.length
              ? "Voir les brouillons"
              : "Préparer une facture"}
        </button>
        <p>
          Facultatif · Dans Paramètres et sociétés, enregistrez vos délais et
          vos prestations habituelles.
        </p>
      </details>
    </section>
  );
}

export function DraftGuide({ c, d, day }: { c: Company; d: Doc; day: string }) {
  const checks = invoiceChecks(c, d, day);
  const missing = setupChecks(c).filter((x) => !x.done);
  return (
    <div className="series-info hide" aria-live="polite">
      <strong>Première facture · {series(c).next} prévu</strong>
      <ul className="draft-checks">
        {checks.map((x) => (
          <li key={x.title}>
            <Tick done={x.done} />
            {x.title}
          </li>
        ))}
      </ul>
      {missing.length > 0 && (
        <p>
          Dans la fiche société, complétez les rubriques suivantes avant
          validation — {missing.map((x) => x.title).join(", ")}.
        </p>
      )}
      {series(c).canOpen && (
        <p>
          Si vous avez déjà facturé ailleurs, vérifiez le numéro de départ dans
          États financiers avant d’enregistrer le premier brouillon.
        </p>
      )}
    </div>
  );
}
