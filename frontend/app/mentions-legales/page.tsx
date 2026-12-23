import type { Metadata } from "next";
import { Container, Section, Text, Title } from "@/components/ui";
import { legalInfo } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Mentions légales",
  alternates: { canonical: "/mentions-legales" },
  description: "Mentions légales d'Oxideve, organisme de formation professionnelle : éditeur du site, directrice de la publication, hébergeur et crédits.",
};

export default function MentionsLegalesPage() {
  const identity = [
    legalInfo.legalName && legalInfo.legalForm ? `${legalInfo.legalName}, ${legalInfo.legalForm}` : legalInfo.legalName || legalInfo.legalForm,
    legalInfo.shareCapital && `Capital social : ${legalInfo.shareCapital}`,
    legalInfo.rcs,
    `SIRET : ${legalInfo.siret}`,
    `Code APE : ${legalInfo.ape}`,
    legalInfo.vatNumber && `N° de TVA intracommunautaire : ${legalInfo.vatNumber}`,
  ].filter(Boolean) as string[];

  return (
    <Section>
      <Container>
        <Title as="h1" eyebrow="Mentions légales" title="Informations légales Oxideve" />
        <div className="legal-stack">
          <h2>Éditeur du site</h2>
          <Text>
            Le site oxideve.com est édité par {legalInfo.brand}, organisme de formation professionnelle (sécurité, bureautique, management,
            habilitations et énergies renouvelables).
          </Text>
          <ul>
            {identity.map((line) => (
              <li key={line}>{line}</li>
            ))}
            <li>Siège : {legalInfo.address}</li>
            <li>Organisme de formation déclaré sous le n° {legalInfo.activityDeclaration}. Cet enregistrement ne vaut pas agrément de l&apos;État.</li>
            <li>Formation exonérée de TVA : TVA non applicable, article 261 4° du CGI.</li>
            <li>
              Contact : <a href={`mailto:${legalInfo.email}`}>{legalInfo.email}</a> — {legalInfo.phone}
            </li>
          </ul>

          <h2>Directrice de la publication</h2>
          <Text>{legalInfo.publicationDirector}, joignable à l&apos;adresse {legalInfo.email}.</Text>

          <h2>Hébergeur</h2>
          <Text>
            Le site est hébergé par {legalInfo.host.name}, {legalInfo.host.address} —{" "}
            <a href={legalInfo.host.url} rel="noopener noreferrer" target="_blank">
              infomaniak.com
            </a>
            .
          </Text>

          <h2>Certification qualité</h2>
          <Text>
            La certification qualité a été délivrée au titre de la catégorie d&apos;action suivante : actions de formation (Qualiopi, certificat
            n° QUA006534, ICPF, valable du 12 décembre 2026 au 11 décembre 2029).
          </Text>

          <h2>Propriété intellectuelle</h2>
          <Text>
            Les textes, images, logos, programmes et supports présents sur ce site sont la propriété d&apos;Oxideve ou de ses partenaires.
            Toute reproduction sans autorisation écrite est interdite. Les logos des partenaires et des certifications restent la propriété de
            leurs détenteurs.
          </Text>

          <h2>Données personnelles</h2>
          <Text>
            Le traitement de vos données et l&apos;exercice de vos droits sont décrits dans notre{" "}
            <a href="/politique-confidentialite">politique de confidentialité</a>.
          </Text>

          <h2>Crédits photographiques</h2>
          <Text>
            Photographie de l&apos;onduleur Huawei SUN2000 par Asurnipal (Wikimedia Commons, licence CC BY-SA 4.0) ; photographie de
            l&apos;électricien devant une armoire électrique par Cláudio Marques Unip. LDA (Wikimedia Commons, licence CC BY-SA 4.0).
          </Text>
        </div>
      </Container>
    </Section>
  );
}
