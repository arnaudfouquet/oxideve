import type { Metadata } from "next";
import { Container, Section, Text, Title } from "@/components/ui";

export const metadata: Metadata = {
  title: "Politique de confidentialité",
  alternates: { canonical: "/politique-confidentialite" },
  description: "Comment Oxideve utilise et conserve les informations transmises via ses formulaires d'inscription et de contact.",
};

export default function PolitiqueConfidentialitePage() {
  return (
    <Section>
      <Container>
        <Title as="h1" eyebrow="Confidentialité" title="Politique de confidentialité" />
        <div className="legal-stack">
          <Text>Les informations transmises via les formulaires servent uniquement à traiter les demandes d'inscription, de contact et de suivi associées aux parcours Oxideve.</Text>
          <Text>Les données utiles à la relation commerciale et administrative sont conservées selon les obligations applicables et ne sont pas exposées dans la navigation publique.</Text>
        </div>
      </Container>
    </Section>
  );
}