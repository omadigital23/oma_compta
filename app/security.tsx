import { useState } from "react";
import Image from "next/image";
import type { SupabaseClient } from "@supabase/supabase-js";
import { exposed } from "@/lib/password";

export function Security({ auth }: { auth: SupabaseClient["auth"] }) {
  const [pending, set] = useState<{ id: string; qr: string }>(),
    [message, notify] = useState(""),
    [busy, wait] = useState(false);
  async function run(fn: () => Promise<void>) {
    wait(true);
    notify("");
    try {
      await fn();
    } catch {
      notify(
        "Opération interrompue. Vérifiez le code ou la connexion avant de réessayer.",
      );
    } finally {
      wait(false);
    }
  }
  return (
    <details className="hide">
      <summary>Sécurité du compte</summary>
      <h3>Double authentification</h3>
      <p>
        Utilisez l’application d’authentification du titulaire. Conservez un
        moyen de récupération dans cette application. En cas de perte,
        l’administrateur Supabase devra vérifier votre identité avant de
        réinitialiser le facteur.
      </p>
      {!pending ? (
        <button
          disabled={busy}
          onClick={() =>
            run(async () => {
              const list = await auth.mfa.listFactors();
              if (list.error) throw list.error;
              if (list.data.totp.length) {
                notify("Double authentification déjà active.");
                return;
              }
              for (const x of list.data.all)
                if (
                  x.factor_type === "totp" &&
                  x.status === "unverified" &&
                  x.friendly_name === "SOJIF Compta"
                )
                  await auth.mfa.unenroll({ factorId: x.id });
              const result = await auth.mfa.enroll({
                factorType: "totp",
                friendlyName: "SOJIF Compta",
                issuer: "SOJIF Compta",
              });
              if (result.error) throw result.error;
              set({ id: result.data.id, qr: result.data.totp.qr_code });
            })
          }
        >
          Configurer la double authentification
        </button>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const code = String(new FormData(e.currentTarget).get("code"));
            void run(async () => {
              const { error } = await auth.mfa.challengeAndVerify({
                factorId: pending.id,
                code,
              });
              if (error) throw error;
              set(undefined);
              notify(
                "Double authentification activée. Un code sera demandé à chaque connexion.",
              );
            });
          }}
        >
          <p>
            Scannez ce QR code confidentiel, puis saisissez le code à six
            chiffres. Ne partagez ni le QR code ni le code.
          </p>
          <Image
            alt="QR code confidentiel"
            unoptimized
            src={pending.qr}
            width={220}
            height={220}
          />
          <label>
            Code temporaire
            <input
              required
              name="code"
              autoComplete="one-time-code"
              inputMode="numeric"
              pattern="[0-9]{6}"
            />
          </label>
          <button disabled={busy}>Activer</button>
          <button type="button" disabled={busy} onClick={() => set(undefined)}>
            Annuler
          </button>
        </form>
      )}
      <h3>Contrôle des fuites de mots de passe</h3>
      <p>
        Sur demande, le navigateur envoie uniquement les cinq premiers
        caractères de l’empreinte à Have I Been Pwned. La comparaison se fait
        sur cet appareil. Une absence de résultat ne garantit pas la sécurité du
        mot de passe.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const p = String(new FormData(e.currentTarget).get("candidate"));
          e.currentTarget.reset();
          void run(async () => {
            notify(
              (await exposed(p))
                ? "Mot de passe signalé dans une fuite. Remplacez-le immédiatement."
                : "Aucune correspondance trouvée dans les fuites consultées.",
            );
          });
        }}
      >
        <label>
          Mot de passe à vérifier
          <input name="candidate" type="password" autoComplete="off" required />
        </label>
        <button disabled={busy}>Vérifier sans modifier le mot de passe</button>
      </form>
      <details>
        <summary>Changer le mot de passe</summary>
        <p>
          Activez d’abord la double authentification. La vérification des fuites
          décrite ci-dessus est appliquée au nouveau mot de passe.
        </p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget),
              p = String(f.get("new"));
            e.currentTarget.reset();
            void run(async () => {
              if (p !== f.get("repeat")) {
                notify("Les deux mots de passe diffèrent.");
                return;
              }
              const level = await auth.mfa.getAuthenticatorAssuranceLevel();
              if (level.data?.currentLevel !== "aal2") {
                notify(
                  "Activez la double authentification puis reconnectez-vous.",
                );
                return;
              }
              if (await exposed(p)) {
                notify("Mot de passe compromis. Choisissez-en un autre.");
                return;
              }
              const { error } = await auth.updateUser({ password: p });
              if (error) {
                notify("Changement refusé. Reconnectez-vous puis réessayez.");
                return;
              }
              notify("Mot de passe changé.");
            });
          }}
        >
          <label>
            Nouveau mot de passe
            <input
              name="new"
              type="password"
              required
              minLength={14}
              autoComplete="new-password"
            />
          </label>
          <label>
            Confirmation
            <input
              name="repeat"
              type="password"
              required
              minLength={14}
              autoComplete="new-password"
            />
          </label>
          <button disabled={busy}>Contrôler et changer le mot de passe</button>
        </form>
      </details>
      <p role="status">{message}</p>
    </details>
  );
}
