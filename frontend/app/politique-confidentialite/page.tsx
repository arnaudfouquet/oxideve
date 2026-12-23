import type { Metadata } from "next";
import { Container, Section, Text, Title } from "@/components/ui";
import { legalInfo, retention } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  alternates: { canonical: "/politique-confidentialite" },
  description:
    "Comment Oxideve collecte, utilise et conserve vos données personnelles : finalités, durées de conservation, cookies, droits RGPD et recours auprès de la CNIL.",
};

export default function PolitiqueConfidentialitePage() {
  return (
    <Section>
      <Container>
        <Title as="h1" eyebrow="Confidentialité" title="Politique de confidentialité" />
        <div className="legal-stack">
          <Text>
            Oxideve attache de l&apos;importance à la protection de vos données personnelles et les traite conformément au règlement
            européen (RGPD) et à la loi Informatique et Libertés.
          </Text>

          <h2>Responsable du traitement</h2>
          <Text>
            {legalInfo.brand}, {legalInfo.address}, SIRET {legalInfo.siret}. Directrice de la publication : {legalInfo.publicationDirector}.
            Contact pour toute question relative aux données personnelles : <a href={`mailto:${legalInfo.email}`}>{legalInfo.email}</a>.
          </Text>

          <h2>Données collectées et finalités</h2>
          <ul>
            <li>
              <strong>Demande de contact, de devis ou d&apos;inscription</strong> (identité, société, coordonnées, message) : répondre à votre
              demande et organiser la formation. Base légale : mesures précontractuelles et exécution du contrat.
            </li>
            <li>
              <strong>Bulletin d&apos;inscription et suivi de formation</strong> (identité et coordonnées des stagiaires, financeur,
              présence, évaluations, résultats) : gérer la session, établir les documents réglementaires et justifier de l&apos;action
              auprès des financeurs. Base légale : exécution du contrat et obligations légales (formation professionnelle, Qualiopi).
            </li>
            <li>
              <strong>Auto-évaluations</strong> (réponses et coordonnées indiquées) : calculer votre résultat et vous proposer un
              parcours adapté. Base légale : votre demande et notre intérêt légitime à conseiller nos clients.
            </li>
            <li>
              <strong>Avis et retours</strong> (nom, message, photo éventuelle) : recueillir votre retour et, avec votre accord, le
              publier sur le site. Base légale : votre consentement.
            </li>
            <li>
              <strong>Mesure d&apos;audience</strong> (pages vues, provenance, appareil) : comprendre l&apos;usage du site pour l&apos;améliorer.
              Base légale : votre consentement (voir « Cookies »).
            </li>
          </ul>

          <h2>Destinataires</h2>
          <Text>
            Les données sont destinées aux équipes d&apos;Oxideve et, lorsque la formation est financée, aux organismes concernés (OPCO,
            France Travail, Caisse des dépôts pour le CPF). Nos prestataires techniques n&apos;agissent que sur nos instructions :
            {" "}{legalInfo.host.name} (hébergement, Suisse, pays reconnu comme adéquat par la Commission européenne), un prestataire
            d&apos;envoi d&apos;e-mails transactionnels (Brevo) et, si vous l&apos;acceptez, Google (mesure d&apos;audience). Vos données ne sont
            jamais vendues.
          </Text>

          <h2>Durées de conservation</h2>
          <ul>
            <li>Demandes de contact et prospects : {retention.contact}.</li>
            <li>Dossiers de formation (inscription, présence, évaluations, certificats) : {retention.training}.</li>
            <li>Pièces comptables : {retention.accounting}.</li>
            <li>Mesure d&apos;audience : {retention.analytics}.</li>
          </ul>
          <Text>À l&apos;issue de ces durées, les données sont supprimées ou anonymisées.</Text>

          <h2 id="cookies">Cookies</h2>
          <Text>
            Le site ne dépose aucun cookie publicitaire. Avec votre accord uniquement, Google Analytics dépose des cookies de mesure
            d&apos;audience (durée maximale de 13 mois). Vous pouvez accepter ou refuser à l&apos;ouverture du site, puis modifier votre choix à
            tout moment avec le lien « Gérer les cookies » en bas de page. Refuser n&apos;a aucune incidence sur votre navigation. Google
            Search Console, utilisé pour le suivi de notre référencement, ne dépose aucun cookie chez les visiteurs.
          </Text>

          <h2>Vos droits</h2>
          <Text>
            Vous disposez des droits d&apos;accès, de rectification, d&apos;effacement, d&apos;opposition, de limitation et de portabilité de
            vos données, ainsi que du droit de retirer votre consentement à tout moment et de définir des directives sur le sort de vos
            données après votre décès. Pour les exercer, écrivez à <a href={`mailto:${legalInfo.email}`}>{legalInfo.email}</a> : nous
            répondons dans un délai d&apos;un mois. Une pièce d&apos;identité peut être demandée en cas de doute.
          </Text>
          <Text>
            Si vous estimez, après nous avoir contactés, que vos droits ne sont pas respectés, vous pouvez introduire une réclamation
            auprès de la CNIL : 3 place de Fontenoy, TSA 80715, 75334 Paris Cedex 07 —{" "}
            <a href="https://www.cnil.fr/fr/plaintes" rel="noopener noreferrer" target="_blank">
              cnil.fr/fr/plaintes
            </a>
            .
          </Text>

          <h2>Sécurité</h2>
          <Text>
            Les échanges avec le site sont chiffrés (HTTPS), l&apos;accès à l&apos;espace d&apos;administration est protégé et limité aux
            personnes habilitées.
          </Text>

          <Text>Dernière mise à jour : décembre 2026.</Text>
        </div>
      </Container>
    </Section>
  );
}
