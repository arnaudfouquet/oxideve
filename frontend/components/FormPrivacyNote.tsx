import Link from "next/link";

/** Mention d'information RGPD à placer sous chaque formulaire qui collecte des données. */
export function FormPrivacyNote({ purpose = "traiter votre demande" }: { purpose?: string }) {
  return (
    <p className="form-privacy-note">
      Les informations saisies sont utilisées par Oxideve pour {purpose}. Vous pouvez exercer vos droits d&apos;accès, de rectification et
      de suppression en écrivant à contact@oxideve.com. Pour en savoir plus :{" "}
      <Link href="/politique-confidentialite">politique de confidentialité</Link>.
    </p>
  );
}
