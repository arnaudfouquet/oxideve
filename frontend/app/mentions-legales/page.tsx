import type { Metadata } from "next";
import { Container, Section, Text, Title } from "@/components/ui";

export const metadata: Metadata = {
  title: "Mentions légales",
  alternates: { canonical: "/mentions-legales" },
  description: "Mentions légales d'Oxideve, organisme de formation professionnelle : éditeur du site, contact et crédits photographiques.",
};

export default function MentionsLegalesPage() {
  return (
    <Section>
      <Container>
        <Title as="h1" eyebrow="Mentions légales" title="Informations légales Oxideve" />
        <div className="legal-stack">
          <Text>Oxideve est un organisme de formation professionnelle proposant des parcours en sécurité, bureautique, management, habilitations et énergies renouvelables.</Text>
          <Text>Pour toute demande relative au site, aux contenus ou à l'exercice de vos droits, utilisez l'adresse de contact diffusée dans le pied de page.</Text>
          <Text>
            Crédits photographiques : photographie de l'onduleur Huawei SUN2000 par Asurnipal (Wikimedia Commons, licence CC BY-SA 4.0) ;
            photographie de l'électricien devant une armoire électrique par Cláudio Marques Unip. LDA (Wikimedia Commons, licence CC BY-SA 4.0).
          </Text>
        </div>
      </Container>
    </Section>
  );
}