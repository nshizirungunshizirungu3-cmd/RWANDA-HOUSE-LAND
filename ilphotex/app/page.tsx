"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import AgentCard from "./agents/agent-card";
import InstallPrompt from "./install-prompt";

const navItems = ["Home", "House", "Car", "Buy", "Rent", "Favourite", "Other Kind", "Seller"];
const partnerLogos = [
  { name: "Savannah Creek", src: "/partners/savannah-creek.png" },
  { name: "National Land Authority", src: "/partners/nla.png" },
  { name: "Rwanda Revenue Authority", src: "/partners/rra.png" },
  { name: "Government of Rwanda", src: "/partners/rwanda-government.png" },
  { name: "ILPHOTEX LTD", src: "/partners/ilphotex.png" },
  { name: "DK", src: "/partners/dk.png" },
  { name: "MTN MoMo", src: "/partners/mtn-momo.png" },
];
type Language = "en" | "rw" | "fr";
type HomeListing = {
  id: string;
  title: string;
  category: "HOUSE" | "LAND" | "CAR" | "OTHER";
  listingType: "SALE" | "RENT";
  rentalPeriod: "DAY" | "MONTH" | "YEAR" | null;
  price: string | null;
  location: string | null;
  image: string | null;
};
type HomeListingsPage = {
  listings: HomeListing[];
  totalCount: number;
  page: number;
  pageSize: number;
};
type HomeAgent = {
  id: string;
  name: string;
  province: string | null;
  district: string | null;
  approvedListings: number;
  hasProfilePhoto: boolean;
};

function isHomeListing(value: unknown): value is HomeListing {
  if (typeof value !== "object" || value === null) return false;
  const listing = value as Record<string, unknown>;
  return (
    typeof listing.id === "string" &&
    typeof listing.title === "string" &&
    ["HOUSE", "LAND", "CAR", "OTHER"].includes(String(listing.category)) &&
    ["SALE", "RENT"].includes(String(listing.listingType)) &&
    (listing.rentalPeriod === null ||
      ["DAY", "MONTH", "YEAR"].includes(String(listing.rentalPeriod))) &&
    (typeof listing.price === "string" || listing.price === null) &&
    (typeof listing.location === "string" || listing.location === null) &&
    (typeof listing.image === "string" || listing.image === null)
  );
}

function isHomeListingsPage(value: unknown): value is HomeListingsPage {
  if (typeof value !== "object" || value === null) return false;
  const page = value as Record<string, unknown>;
  return (
    Number.isSafeInteger(page.totalCount) &&
    Number.isSafeInteger(page.page) &&
    Number.isSafeInteger(page.pageSize) &&
    Array.isArray(page.listings) &&
    page.listings.every(isHomeListing)
  );
}

function isHomeAgent(value: unknown): value is HomeAgent {
  if (typeof value !== "object" || value === null) return false;
  const agent = value as Record<string, unknown>;
  return (
    typeof agent.id === "string" &&
    typeof agent.name === "string" &&
    (typeof agent.province === "string" || agent.province === null) &&
    (typeof agent.district === "string" || agent.district === null) &&
    typeof agent.approvedListings === "number" &&
    typeof agent.hasProfilePhoto === "boolean"
  );
}

const languageOptions: { code: Language; label: string; shortLabel: string }[] = [
  { code: "en", label: "English", shortLabel: "EN" },
  { code: "rw", label: "Kinyarwanda", shortLabel: "RW" },
  { code: "fr", label: "Français", shortLabel: "FR" },
];

const translations = {
  en: {
    nav: ["Home", "House", "Car", "Buy", "Rent", "Favourite", "Other Kind", "Seller"],
    agent: "Agent", seller: "Seller", support: "Support",
    aboutUs: "About Us", tutorial: "Tutorial", update: "Update", workingHours: "Working hours 24/7", partners: "Our Partners",
    installApp: "Install App", installHelpTitle: "Install ILS", iosInstallHelp: "Tap Share, then choose Add to Home Screen.", browserInstallHelp: "Open your browser menu and choose Install app or Add to Home Screen.", close: "Close",
    login: "Login", openAccount: "Open Account", chooseLanguage: "Choose language",
    heroTitle: "Find a place", heroSubtitle: "that feels like home.",
    heroDescription: "Discover houses, land and vehicles across Rwanda. Browse listings reviewed by ILS and find the right fit for you.",
    searchPlaceholder: "Search neighborhoods or properties in Rwanda", search: "Search",
    marketplace: "RWANDA'S PROPERTY MARKETPLACE", verified: "Verified Agents", secure: "Secure Transactions",
    category: "Category", name: "Name", searchName: "Search name", location: "Location",
    district: "District or sector", listingType: "Listing type", photo: "Photo", uploadImage: "Upload image",
    featured: "Featured", resultsFor: "Results for", latestListings: "Latest listings", viewAll: "View all",
    forSale: "For Sale", forRent: "For Rent", saleLabel: "Sale", rentLabel: "Rent", recentlyUploaded: "Recently uploaded", viewDetails: "View Details",
    noListings: "No listings found. Try a different property name or location.", listingsLoadError: "Approved listings could not be loaded. Please try again shortly.", loadMore: "Load more",
    browseProperties: "Browse properties", available: "Available", newLabel: "New", listingsCount: "listings", loadingMore: "Loading…",
    footerDescription: "Reliable property and vehicle listings across Rwanda, approved and managed by ILS.",
    quickLinks: "Quick links", contact: "Contact", terms: "Terms & Conditions", privacy: "Privacy Policy",
    madeBy: "Made by ILPHOTEX with NPS", copyright: "All rights reserved.",
    house: "House", land: "Land", car: "Car", other: "Other", month: "Month", day: "Day",
    contactForPrice: "Contact ILS for price", year: "Year",
    ourAgents: "Meet our agents", agentsIntro: "Work with ILS-approved agents across Rwanda.",
    verifiedAgent: "Verified agent", approvedListings: "approved listings",
    agentsLoadError: "Agents could not be loaded. Please try again shortly.",
    seeAll: "See all", viewProfile: "View profile", propertySingular: "property", propertiesPlural: "properties",
  },
  rw: {
    nav: ["Ahabanza", "Amazu", "Imodoka", "Gura", "Kodesha", "Ibyakunzwe", "Ibindi", "Ugurisha"],
    agent: "Umukozi", seller: "Ugurisha", support: "Ubufasha",
    aboutUs: "Ibyerekeye twe", tutorial: "Amabwiriza", update: "Amakuru", workingHours: "Amasaha yo gukora 24/7", partners: "Abafatanyabikorwa bacu",
    installApp: "Shyiramo porogaramu", installHelpTitle: "Shyiramo ILS", iosInstallHelp: "Kanda kuri Share, uhitemo Add to Home Screen.", browserInstallHelp: "Fungura menu ya browser uhitemo Install app cyangwa Add to Home Screen.", close: "Funga",
    login: "Injira", openAccount: "Fungura konti", chooseLanguage: "Hitamo ururimi",
    heroTitle: "Shaka aho kuba", heroSubtitle: "wumva ari iwanyu.",
    heroDescription: "Menya amazu, ubutaka n’imodoka biri hirya no hino mu Rwanda. Reba amatangazo yagenzuwe na ILS uhitemo ikubereye.",
    searchPlaceholder: "Shakisha aho utuye cyangwa umutungo mu Rwanda", search: "Shakisha",
    marketplace: "ISOKO RY’IMITUNGO MU RWANDA", verified: "Abahuza bagenzuwe", secure: "Ihererekanya ryizewe",
    category: "Icyiciro", name: "Izina", searchName: "Shakisha izina", location: "Aho biherereye",
    district: "Akarere cyangwa umurenge", listingType: "Uburyo bwo gutanga", photo: "Ifoto", uploadImage: "Shyiraho ifoto",
    featured: "Byatoranyijwe", resultsFor: "Ibisubizo bya", latestListings: "Amatangazo aheruka", viewAll: "Reba byose",
    forSale: "Biragurishwa", forRent: "Birakodeshwa", saleLabel: "Kugurisha", rentLabel: "Gukodesha", recentlyUploaded: "Byashyizweho vuba", viewDetails: "Reba birambuye",
    noListings: "Nta matangazo abonetse. Gerageza gushakisha irindi zina cyangwa aho biherereye.", listingsLoadError: "Amatangazo yemejwe ntiyashoboye kuzanwa. Ongera ugerageze nyuma gato.", loadMore: "Reba ibindi",
    browseProperties: "Reba imitungo", available: "Biracyaboneka", newLabel: "Bishya", listingsCount: "amatangazo", loadingMore: "Birimo kuzanwa…",
    footerDescription: "Amatangazo yizewe y’imitungo n’imodoka mu Rwanda, agenwe kandi acungwa na ILS.",
    quickLinks: "Ahuza y’ingenzi", contact: "Twandikire", terms: "Amabwiriza n’amategeko", privacy: "Amabwiriza y’ibanga",
    madeBy: "Byakozwe na ILPHOTEX na NPS", copyright: "Uburenganzira bwose burabitswe.",
    house: "Inzu", land: "Ubutaka", car: "Imodoka", other: "Ibindi", month: "Ukwezi", day: "Umunsi",
    contactForPrice: "Baza ILS igiciro", year: "Umwaka",
    ourAgents: "Abakozi bacu", agentsIntro: "Korana n'abakozi ba ILS bemejwe hirya no hino mu Rwanda.",
    verifiedAgent: "Umukozi wa ILS wemejwe", approvedListings: "amatangazo yemejwe",
    agentsLoadError: "Abakozi ntibashoboye kuzanwa. Ongera ugerageze nyuma gato.",
    seeAll: "Bose", viewProfile: "Reba umwirondoro", propertySingular: "umutungo", propertiesPlural: "imitungo",
  },
  fr: {
    nav: ["Accueil", "Maison", "Voiture", "Acheter", "Louer", "Favoris", "Autres", "Vendeur"],
    agent: "Agent", seller: "Vendeur", support: "Assistance",
    aboutUs: "À propos", tutorial: "Tutoriel", update: "Actualités", workingHours: "Horaires 24/7", partners: "Nos partenaires",
    installApp: "Installer l’application", installHelpTitle: "Installer ILS", iosInstallHelp: "Touchez Partager, puis choisissez Sur l’écran d’accueil.", browserInstallHelp: "Ouvrez le menu du navigateur et choisissez Installer l’application ou Ajouter à l’écran d’accueil.", close: "Fermer",
    login: "Connexion", openAccount: "Créer un compte", chooseLanguage: "Choisir la langue",
    heroTitle: "Trouvez un lieu", heroSubtitle: "où vous vous sentez chez vous.",
    heroDescription: "Découvrez des maisons, des terrains et des véhicules partout au Rwanda. Consultez les annonces vérifiées par ILS et trouvez ce qui vous convient.",
    searchPlaceholder: "Rechercher des quartiers ou des biens au Rwanda", search: "Rechercher",
    marketplace: "MARCHÉ IMMOBILIER DU RWANDA", verified: "Agents vérifiés", secure: "Transactions sécurisées",
    category: "Catégorie", name: "Nom", searchName: "Rechercher un nom", location: "Emplacement",
    district: "District ou secteur", listingType: "Type d’annonce", photo: "Photo", uploadImage: "Ajouter une photo",
    featured: "À la une", resultsFor: "Résultats pour", latestListings: "Dernières annonces", viewAll: "Tout voir",
    forSale: "À vendre", forRent: "À louer", saleLabel: "Vente", rentLabel: "Location", recentlyUploaded: "Publié récemment", viewDetails: "Voir les détails",
    noListings: "Aucune annonce trouvée. Essayez un autre nom de bien ou emplacement.", listingsLoadError: "Impossible de charger les annonces approuvées. Veuillez réessayer bientôt.", loadMore: "Voir plus",
    browseProperties: "Parcourir les biens", available: "Disponible", newLabel: "Nouveau", listingsCount: "annonces", loadingMore: "Chargement…",
    footerDescription: "Annonces immobilières et automobiles fiables au Rwanda, approuvées et gérées par ILS.",
    quickLinks: "Liens rapides", contact: "Contact", terms: "Conditions générales", privacy: "Politique de confidentialité",
    madeBy: "Réalisé par ILPHOTEX avec NPS", copyright: "Tous droits réservés.",
    house: "Maison", land: "Terrain", car: "Voiture", other: "Autre", month: "Mois", day: "Jour",
    contactForPrice: "Contacter ILS pour le prix", year: "An",
    ourAgents: "Rencontrez nos agents", agentsIntro: "Collaborez avec les agents ILS agréés au Rwanda.",
    verifiedAgent: "Agent vérifié", approvedListings: "annonces approuvées",
    agentsLoadError: "Impossible de charger les agents. Veuillez réessayer bientôt.",
    seeAll: "Tout voir", viewProfile: "Voir le profil", propertySingular: "bien", propertiesPlural: "biens",
  },
} as const;

const heroImages = [
  "https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?auto=format&fit=crop&w=1800&q=90",
  "https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?auto=format&fit=crop&w=1800&q=90",
  "https://images.unsplash.com/photo-1600607687920-4e2a09cf159d?auto=format&fit=crop&w=1800&q=90",
  "https://images.unsplash.com/photo-1600566753086-00f18fb6b3ea?auto=format&fit=crop&w=1800&q=90",
  "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1800&q=90",
  "https://images.unsplash.com/photo-1618843479313-40f8afb4b4d8?auto=format&fit=crop&w=1800&q=90",
  "https://images.unsplash.com/photo-1500382017468-9049fed747ef?auto=format&fit=crop&w=1800&q=90",
];

function SearchIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="size-5" aria-hidden="true">
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-4-4" />
    </svg>
  );
}

function LocationIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4" aria-hidden="true">
      <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
      <circle cx="12" cy="10" r="2.5" />
    </svg>
  );
}

function NavIcon({ item }: { item: string }) {
  const iconClassName = "size-4 shrink-0 text-[#1768ac] transition-colors group-hover:text-white group-focus-visible:text-white";

  switch (item) {
    case "Home":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <path d="M11.2 2.7a1.1 1.1 0 0 1 1.6 0l8.1 7.1a1.1 1.1 0 0 1-1.4 1.7l-.7-.6V20a1.7 1.7 0 0 1-1.7 1.7H6.9A1.7 1.7 0 0 1 5.2 20v-9.1l-.7.6a1.1 1.1 0 1 1-1.4-1.7l8.1-7.1ZM9.1 21.7v-6.4h5.8v6.4H9.1Z" />
        </svg>
      );
    case "House":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <path d="M3 21.2h18a1 1 0 1 1 0 2H3a1 1 0 1 1 0-2Z" />
          <path d="M5.2 9.5h6.4v11.7H5.2V9.5Zm7.7-6.3h5.9v17.9h-5.9V3.2Z" />
          <path d="M6.8 12.2h.9v1.5h-.9v-1.5Zm2.3 0h.9v1.5h-.9v-1.5Zm-2.3 3.1h.9v1.5h-.9v-1.5Zm2.3 0h.9v1.5h-.9v-1.5Zm5.5-9.1h.9V8h-.9V6.2Zm2.4 0h.9V8h-.9V6.2Zm-2.4 4.1h.9v1.7h-.9v-1.7Zm2.4 0h.9v1.7h-.9v-1.7Zm-2.4 4h.9v1.7h-.9v-1.7Zm2.4 0h.9v1.7h-.9v-1.7Z" />
        </svg>
      );
    case "Car":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <path d="m5.1 8.7 1.8-4a1.6 1.6 0 0 1 1.5-1h7.2a1.6 1.6 0 0 1 1.5 1l1.8 4 2.2 1.8c.5.4.8 1 .8 1.6v5.1a1.3 1.3 0 0 1-1.3 1.3h-1v1.2a1.5 1.5 0 0 1-3 0v-1.2h-9v1.2a1.5 1.5 0 0 1-3 0v-1.2h-1a1.3 1.3 0 0 1-1.3-1.3v-5.1c0-.6.3-1.2.8-1.6l2-1.8Z" />
          <path d="m7.2 8.5 1.4-3h6.8l1.4 3H7.2Z" fill="white" />
          <circle cx="6.8" cy="13.5" r="1.3" fill="white" />
          <circle cx="17.2" cy="13.5" r="1.3" fill="white" />
        </svg>
      );
    case "Buy":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <path d="M2.8 3.5h2.5c.6 0 1.1.4 1.2 1l.5 2h13.4c.9 0 1.5.9 1.2 1.7l-2.1 6.6c-.2.6-.7.9-1.3.9H8.1c-.6 0-1.1-.4-1.2-1L4.9 5.9H2.8a1.2 1.2 0 1 1 0-2.4Z" />
          <circle cx="9" cy="19" r="2" />
          <circle cx="17.2" cy="19" r="2" />
        </svg>
      );
    case "Rent":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <path d="M12 2.5a9.5 9.5 0 1 0 0 19 9.5 9.5 0 0 0 0-19Z" />
          <path d="M12 5.7c.5 0 .9.4.9.9v.5c1.2.2 2.1.7 2.8 1.4.4.4.3 1-.1 1.3-.4.3-.9.2-1.2-.1-.6-.6-1.3-.9-2.3-.9-1.1 0-1.8.5-1.8 1.2 0 .8.8 1.1 2.3 1.5 2 .5 3.5 1.2 3.5 3.1 0 1.6-1.3 2.8-3.2 3.1v.6a.9.9 0 0 1-1.8 0v-.6c-1.4-.2-2.6-.8-3.4-1.7a.9.9 0 0 1 1.3-1.2c.7.7 1.5 1.1 2.8 1.1 1.2 0 2-.5 2-1.3s-.6-1.1-2.4-1.6c-1.8-.5-3.4-1.1-3.4-3 0-1.5 1.2-2.7 3-3v-.5c0-.5.4-.9 1-.9Z" fill="white" />
        </svg>
      );
    case "Favourite":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <path d="M20.8 4.9a5.4 5.4 0 0 0-7.6 0L12 6.1l-1.2-1.2a5.4 5.4 0 0 0-7.6 7.6l1.2 1.2 7.6 7.4 7.6-7.4 1.2-1.2a5.4 5.4 0 0 0 0-7.6Z" />
        </svg>
      );
    case "Other Kind":
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <rect x="3" y="3" width="8" height="8" rx="1.5" />
          <rect x="13" y="3" width="8" height="8" rx="1.5" />
          <rect x="3" y="13" width="8" height="8" rx="1.5" />
          <rect x="13" y="13" width="8" height="8" rx="1.5" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={iconClassName} aria-hidden="true">
          <circle cx="12" cy="7.5" r="4" />
          <path d="M3.7 20.5c.5-4.4 3.4-7 8.3-7s7.8 2.6 8.3 7c.1.6-.4 1.1-1 1.1H4.7c-.6 0-1.1-.5-1-1.1Z" />
        </svg>
      );
  }
}

function SellerOptionIcon({ item }: { item: "agent" | "seller" | "support" }) {
  const className = "size-4 text-[#1768ac]";

  if (item === "seller") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M4 4h16l2 5v2a3 3 0 0 1-2 2.8V20H4v-6.2A3 3 0 0 1 2 11V9l2-5Zm2 2-1.2 3.2V11a1 1 0 0 0 2 0V9h2v2a1 1 0 0 0 2 0V9h2v2a1 1 0 0 0 2 0V9h2v2a1 1 0 0 0 2 0V9.2L18.6 6H6Zm.2 8v4h11.6v-4H6.2Z" />
      </svg>
    );
  }

  if (item === "support") {
    return (
      <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
        <path d="M12 3a9 9 0 0 0-9 9v4a3 3 0 0 0 3 3h2v-7H5a7 7 0 0 1 14 0h-3v7h2a3 3 0 0 0 3-3v-4a9 9 0 0 0-9-9Zm-2 8h4v2h-4v-2Zm0 4h4v2h-4v-2Z" />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <circle cx="12" cy="7" r="4" />
      <path d="M4 21c.5-4.3 3.3-7 8-7s7.5 2.7 8 7H4Z" />
    </svg>
  );
}

export default function Home() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [language, setLanguage] = useState<Language>("en");
  const [languageOpen, setLanguageOpen] = useState(false);
  const [sellerMenuOpen, setSellerMenuOpen] = useState(false);
  const [sellerShowsAgent, setSellerShowsAgent] = useState(true);
  const [twoRowProductCount, setTwoRowProductCount] = useState(2);
  const [favourites, setFavourites] = useState<string[]>([]);
  const [searchText, setSearchText] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [heroImageIndex, setHeroImageIndex] = useState(0);
  const [marketplaceBadgePosition, setMarketplaceBadgePosition] = useState(0);
  const [listings, setListings] = useState<HomeListing[]>([]);
  const [totalListingsCount, setTotalListingsCount] = useState(0);
  const [currentListingPage, setCurrentListingPage] = useState(1);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [loadingMoreListings, setLoadingMoreListings] = useState(false);
  const [listingsError, setListingsError] = useState(false);
  const [agents, setAgents] = useState<HomeAgent[]>([]);
  const [agentsLoading, setAgentsLoading] = useState(true);
  const [agentsError, setAgentsError] = useState(false);
  const copy = translations[language];

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const loadListings = async () => {
      try {
        const response = await fetch("/api/listings?page=1", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load approved listings.");
        const payload: unknown = await response.json();
        if (!isHomeListingsPage(payload)) {
          throw new Error("The approved listings response is invalid.");
        }
        if (active) {
          setListings(payload.listings);
          setTotalListingsCount(payload.totalCount);
          setCurrentListingPage(payload.page);
          setListingsError(false);
        }
      } catch (error) {
        if (!active || (error instanceof Error && error.name === "AbortError")) return;
        setListingsError(true);
      } finally {
        if (active) setListingsLoading(false);
      }
    };

    void loadListings();
    const intervalId = window.setInterval(() => void loadListings(), 30_000);
    window.addEventListener("focus", loadListings);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadListings);
    };
  }, []);

  useEffect(() => {
    const updateTwoRowProductCount = () => {
      setTwoRowProductCount(
        window.innerWidth >= 1024 ? 6 : window.innerWidth >= 640 ? 4 : 2,
      );
    };
    updateTwoRowProductCount();
    window.addEventListener("resize", updateTwoRowProductCount);
    return () => window.removeEventListener("resize", updateTwoRowProductCount);
  }, []);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();

    const loadAgents = async () => {
      try {
        const response = await fetch("/api/agents", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) throw new Error("Unable to load approved agents.");
        const payload: unknown = await response.json();
        if (
          typeof payload !== "object" ||
          payload === null ||
          !("agents" in payload) ||
          !Array.isArray(payload.agents) ||
          !payload.agents.every(isHomeAgent)
        ) {
          throw new Error("The approved agents response is invalid.");
        }
        if (active) {
          setAgents(payload.agents);
          setAgentsError(false);
        }
      } catch (error) {
        if (!active || (error instanceof Error && error.name === "AbortError")) return;
        setAgentsError(true);
      } finally {
        if (active) setAgentsLoading(false);
      }
    };

    void loadAgents();
    const intervalId = window.setInterval(() => void loadAgents(), 30_000);
    window.addEventListener("focus", loadAgents);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(intervalId);
      window.removeEventListener("focus", loadAgents);
    };
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setHeroImageIndex((currentIndex) => (currentIndex + 1) % heroImages.length);
      setMarketplaceBadgePosition((currentPosition) => (currentPosition + 1) % 3);
    }, 18000);

    return () => window.clearInterval(intervalId);
  }, []);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setSellerShowsAgent((showingAgent) => !showingAgent);
    }, 30000);

    return () => window.clearInterval(intervalId);
  }, []);

  const categoryLabels = {
    HOUSE: copy.house,
    LAND: copy.land,
    CAR: copy.car,
    OTHER: copy.other,
  };

  const filteredListings = listings.filter((listing) => {
    const searchableText = `${listing.title} ${listing.location ?? ""} ${categoryLabels[listing.category]}`.toLowerCase();
    return searchableText.includes(appliedSearch.toLowerCase());
  });

  const toggleFavourite = (listingId: string) => {
    setFavourites((current) =>
      current.includes(listingId)
        ? current.filter((item) => item !== listingId)
        : [...current, listingId],
    );
  };

  const loadMoreListings = async () => {
    if (loadingMoreListings || listings.length >= totalListingsCount) return;
    setLoadingMoreListings(true);
    try {
      const response = await fetch(`/api/listings?page=${currentListingPage + 1}`, {
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Unable to load more approved listings.");
      const payload: unknown = await response.json();
      if (!isHomeListingsPage(payload)) {
        throw new Error("The approved listings response is invalid.");
      }
      setListings((current) => {
        const existingIds = new Set(current.map((listing) => listing.id));
        return [
          ...current,
          ...payload.listings.filter((listing) => !existingIds.has(listing.id)),
        ];
      });
      setTotalListingsCount(payload.totalCount);
      setCurrentListingPage(payload.page);
      setListingsError(false);
    } catch {
      setListingsError(true);
    } finally {
      setLoadingMoreListings(false);
    }
  };

  const renderListingCard = (listing: HomeListing, status: "new" | "available" = "available") => {
    const price = listing.price
      ? `RWF ${Number(listing.price).toLocaleString("en-RW")}`
      : copy.contactForPrice;

    return (
      <article key={listing.id} className="group overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-md">
        <div className="relative h-40 overflow-hidden bg-gradient-to-br from-[#073b70] to-[#1768ac]">
          {listing.image ? <Image fill unoptimized sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw" src={listing.image} alt={listing.title} className="object-cover transition duration-300 group-hover:scale-[1.03]" /> : <div className="flex h-full items-center justify-center text-sm font-semibold text-white/80">ILS Rwanda House Land</div>}
          <div className="absolute left-2 top-2 flex flex-wrap gap-1.5">
            <span className={`rounded-full px-2.5 py-1 text-[11px] font-bold text-white shadow-sm ${status === "new" ? "bg-[#e95c0c]" : "bg-[#80c813]"}`}>
              {status === "new" ? copy.newLabel : copy.available}
            </span>
            <span className="rounded-full bg-[#073b70]/90 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              {listing.listingType === "RENT" ? copy.rentLabel : copy.saleLabel}
            </span>
          </div>
          <button
            aria-label={copy.nav[5]}
            aria-pressed={favourites.includes(listing.id)}
            className={`absolute right-2 top-2 flex size-9 items-center justify-center rounded-full bg-white/95 shadow-sm transition hover:scale-105 ${favourites.includes(listing.id) ? "text-rose-600" : "text-slate-400"}`}
            onClick={() => toggleFavourite(listing.id)}
            type="button"
          >
            <svg aria-hidden="true" className="size-5" fill={favourites.includes(listing.id) ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" viewBox="0 0 24 24">
              <path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
        <div className="p-3">
          <h3 className="truncate text-sm font-semibold text-slate-800" title={listing.title}>{listing.title}</h3>
          <p className="mt-1 text-sm font-extrabold text-[#1768ac]">{price}</p>
          <p className="mt-1 text-xs text-slate-500">{categoryLabels[listing.category]} · {listing.listingType === "RENT" ? copy.rentLabel : copy.saleLabel}</p>
          <p className="mt-1 flex items-center gap-1 truncate text-xs text-slate-500" title={listing.location ?? copy.location}>
            <LocationIcon />
            {listing.location ?? copy.location}
          </p>
          <Link
            aria-label={`${copy.viewDetails}: ${listing.title}`}
            className="mt-3 inline-flex min-h-9 w-full items-center justify-center rounded-md bg-[#1768ac] px-3 py-2 text-xs font-bold text-white transition hover:bg-[#12598f] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-200"
            href={`/property/${encodeURIComponent(listing.id)}`}
          >
            {copy.viewDetails}
          </Link>
        </div>
      </article>
    );
  };

  const languageMenu = (mobile = false) => (
    <div
      className={`relative ${mobile ? "w-full" : ""}`}
      onMouseEnter={() => {
        if (!mobile) setLanguageOpen(true);
      }}
      onMouseLeave={() => {
        if (!mobile) setLanguageOpen(false);
      }}
    >
      <button
        type="button"
        onClick={() => setLanguageOpen((open) => !open)}
        aria-label={copy.chooseLanguage}
        aria-expanded={languageOpen}
        className={`inline-flex items-center gap-1 rounded-md border border-[#3b6d96] bg-[#245984] px-1.5 py-0.5 text-xs font-semibold text-white shadow-sm transition hover:bg-[#1b4e79] ${mobile ? "w-full justify-between" : ""}`}
      >
        <span className="inline-flex items-center gap-1.5">
          <span className="text-[11px] text-[#a8d534]" aria-hidden="true">文</span>
          {languageOptions.find((option) => option.code === language)?.shortLabel}
        </span>
        <svg viewBox="0 0 20 20" fill="currentColor" className={`size-3 transition-transform ${languageOpen ? "rotate-180" : ""}`} aria-hidden="true">
          <path fillRule="evenodd" d="M5.2 7.5a.75.75 0 0 1 1.06 0L10 11.22l3.72-3.72a.75.75 0 1 1 1.06 1.06l-4.25 4.25a.75.75 0 0 1-1.06 0L5.2 8.56a.75.75 0 0 1 0-1.06Z" clipRule="evenodd" />
        </svg>
      </button>
      {languageOpen && (
        <div className={`absolute z-50 mt-2 min-w-44 overflow-hidden rounded-lg border border-[#15517c] bg-[#073b69] p-1 shadow-xl ${mobile ? "left-0 right-0" : "right-0"}`} role="menu" aria-label={copy.chooseLanguage}>
          {languageOptions.map((option) => (
            <button
              key={option.code}
              type="button"
              role="menuitemradio"
              aria-checked={language === option.code}
              onClick={() => {
                setLanguage(option.code);
                setLanguageOpen(false);
              }}
              className={`flex w-full items-center gap-2 rounded-md px-3 py-2.5 text-left text-sm font-semibold transition-colors ${language === option.code ? "bg-[#104c71] text-[#a8d534]" : "text-white hover:bg-[#104c71]"}`}
            >
              <span className="text-xs font-bold text-[#a8d534]" aria-hidden="true">A文</span>
              {option.label}
              {language === option.code && <span className="ml-auto" aria-hidden="true">✓</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );

  const badgeItems = {
    marketplace: (
      <span key="marketplace" className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/25 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm">
        <span className="size-2 rounded-full bg-emerald-400" />
        {copy.marketplace}
      </span>
    ),
    verified: (
      <span key="verified" className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/25 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4 text-orange-300" aria-hidden="true">
          <path d="M12 3 19 6v5c0 4.5-3 7.5-7 10-4-2.5-7-5.5-7-10V6l7-3Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
        {copy.verified}
      </span>
    ),
    secure: (
      <span key="secure" className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-slate-950/25 px-4 py-2 text-xs font-semibold text-white backdrop-blur-sm">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-4 text-orange-300" aria-hidden="true">
          <path d="M12 3 19 6v5c0 4.5-3 7.5-7 10-4-2.5-7-5.5-7-10V6l7-3Z" />
          <path d="m9 12 2 2 4-4" />
        </svg>
        {copy.secure}
      </span>
    ),
  };

  const badgeOrders = [
    ["marketplace", "verified", "secure"],
    ["verified", "marketplace", "secure"],
    ["verified", "secure", "marketplace"],
  ] as const;
  const badgeOrder = badgeOrders[marketplaceBadgePosition];
  const desktopNavClassName = "group inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-2 text-sm font-semibold transition-colors duration-200 hover:bg-[#80c813] hover:text-white hover:shadow-sm focus-visible:bg-[#80c813] focus-visible:text-white focus-visible:outline-none";

  return (
    <div className="min-h-screen bg-white text-[#18212f]">
      <div className="bg-[#1768ac] text-white">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-x-2 gap-y-1 px-4 py-1 text-[10px] sm:px-6 sm:text-xs">
          <div className="flex min-w-0 items-center gap-2 sm:gap-4">
            <span className="inline-flex items-center gap-1 whitespace-nowrap"><LocationIcon />Kigali - Rwanda</span>
            <span className="inline-flex items-center gap-1 whitespace-nowrap">
              <svg viewBox="0 0 24 24" fill="currentColor" className="size-3.5" aria-hidden="true">
                <path d="M6.6 2.8h3.1c.5 0 .9.3 1 .8l.9 4a1 1 0 0 1-.3 1l-1.9 1.6a15.4 15.4 0 0 0 5.4 5.4l1.6-1.9a1 1 0 0 1 1-.3l4 .9c.5.1.8.5.8 1v3.1c0 .6-.4 1-1 1C10.7 19.4 4.6 13.3 4.6 5.8c0-.6.4-1 1-1Z" />
              </svg>
              <a href="tel:0793360920" className="hover:text-blue-100">0793360920</a>
              <span aria-hidden="true">/</span>
              <a href="tel:+250795975339" className="hover:text-blue-100">+250 795 975 339</a>
            </span>
            <a href="/contact" className="hidden items-center gap-1 whitespace-nowrap hover:text-blue-100 md:inline-flex">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3.5" aria-hidden="true">
                <rect x="3" y="5" width="18" height="14" rx="2" />
                <path d="m4 7 8 6 8-6" />
              </svg>
              ilphotechltd@gmail.com
            </a>
            <span className="hidden items-center gap-1 whitespace-nowrap md:inline-flex">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="size-3.5" aria-hidden="true">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
              {copy.workingHours}
            </span>
          </div>
          <nav aria-label="Additional navigation" className="flex shrink-0 items-center gap-2 sm:gap-4">
            <a href="#about-us" className="whitespace-nowrap hover:text-blue-100">{copy.aboutUs}</a>
            <a href="#tutorial" className="whitespace-nowrap hover:text-blue-100">{copy.tutorial}</a>
            <a href="#updates" className="whitespace-nowrap hover:text-blue-100">{copy.update}</a>
            <a href="#contact" className="whitespace-nowrap hover:text-blue-100">{copy.contact}</a>
          </nav>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-slate-100 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between px-4 py-1 sm:px-6">
          <a href="#" className="-translate-x-4 shrink-0" aria-label="Rwanda House Land home">
            <Image
              src="/ils-rwanda-logo.png"
              alt="Rwanda House Land — Buy, Rent, Sell, Find More"
              width={1152}
              height={768}
              priority
              className="h-auto w-[88px] sm:w-[112px]"
            />
          </a>
          <nav className="hidden items-center gap-2 lg:flex">
            {navItems.map((item, index) => item === "Seller" ? (
              <div key={item} className="relative" onMouseEnter={() => setSellerMenuOpen(true)} onMouseLeave={() => setSellerMenuOpen(false)}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={sellerMenuOpen}
                  onClick={() => setSellerMenuOpen(true)}
                  className={`${desktopNavClassName} text-slate-600`}
                >
                  <NavIcon item={item} />
                  <span className="text-sm font-semibold leading-5">{sellerShowsAgent ? copy.agent : copy.nav[index]}</span>
                </button>
                {sellerMenuOpen && (
                  <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-lg border border-slate-100 bg-white p-2 shadow-xl" role="menu">
                    {([
                      { key: "agent", label: copy.agent, href: "#agent" },
                      { key: "seller", label: copy.seller, href: "#seller" },
                      { key: "support", label: copy.support, href: "#support" },
                    ] as const).map((option) => (
                      <a key={option.key} href={option.href} role="menuitem" className="flex items-center gap-3 rounded-md px-2.5 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#1768ac]">
                        <span className="flex size-7 items-center justify-center rounded-md bg-[#edf2fa]">
                          <SellerOptionIcon item={option.key} />
                        </span>
                        {option.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <a key={item} href={`#${item.toLowerCase().replace(" ", "-")}`} className={`${desktopNavClassName} ${item === "Home" ? "bg-[#eef5ff] text-[#1768ac]" : "text-slate-600"}`}>
                <NavIcon item={item} />
                <span className="text-sm font-semibold leading-5">{copy.nav[index]}</span>
              </a>
            ))}
          </nav>
          <div className="hidden translate-x-6 items-center gap-2 sm:flex">
            {languageMenu()}
            <Link href="/admin/login" className="rounded-md px-3 py-2 text-sm font-semibold text-[#1768ac] transition-colors duration-200 hover:bg-[#1768ac] hover:text-white hover:shadow-sm focus-visible:bg-[#1768ac] focus-visible:text-white focus-visible:outline-none">{copy.login}</Link>
            <Link href="/register" className="rounded-md bg-[#1768ac] px-4 py-2 text-sm font-semibold text-white shadow-sm transition-colors duration-200 hover:bg-[#80c813] focus-visible:bg-[#80c813] focus-visible:outline-none">{copy.openAccount}</Link>
          </div>
          <button type="button" onClick={() => setMenuOpen((open) => !open)} className="flex size-10 items-center justify-center rounded-md border border-slate-200 sm:hidden" aria-label="Toggle navigation" aria-expanded={menuOpen}>
            <span className="text-xl">{menuOpen ? "×" : "☰"}</span>
          </button>
        </div>
        {menuOpen && (
          <nav className="border-t border-slate-100 px-4 pb-4 sm:hidden">
            {navItems.map((item, index) => item === "Seller" ? (
              <div key={item}>
                <button
                  type="button"
                  aria-haspopup="menu"
                  aria-expanded={sellerMenuOpen}
                  onClick={() => setSellerMenuOpen((open) => !open)}
                  className="group flex w-full items-center gap-1.5 rounded-md border-b border-slate-100 px-3 py-3 text-left text-sm font-semibold text-slate-700 transition-colors duration-200 hover:border-[#80c813] hover:bg-[#80c813] hover:text-white focus-visible:border-[#80c813] focus-visible:bg-[#80c813] focus-visible:text-white focus-visible:outline-none"
                >
                  <NavIcon item={item} />
                  <span className="text-sm font-semibold leading-5">{sellerShowsAgent ? copy.agent : copy.nav[index]}</span>
                </button>
                {sellerMenuOpen && (
                  <div className="ml-4 border-b border-slate-100 py-2 pl-3" role="menu">
                    {([
                      { key: "agent", label: copy.agent, href: "#agent" },
                      { key: "seller", label: copy.seller, href: "#seller" },
                      { key: "support", label: copy.support, href: "#support" },
                    ] as const).map((option) => (
                      <a key={option.key} href={option.href} role="menuitem" onClick={() => { setMenuOpen(false); setSellerMenuOpen(false); }} className="flex items-center gap-3 rounded-md px-2 py-2.5 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50 hover:text-[#1768ac]">
                        <span className="flex size-7 items-center justify-center rounded-md bg-[#edf2fa]">
                          <SellerOptionIcon item={option.key} />
                        </span>
                        {option.label}
                      </a>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <a key={item} href={`#${item.toLowerCase().replace(" ", "-")}`} onClick={() => setMenuOpen(false)} className={`group flex items-center gap-1.5 rounded-md border-b px-3 py-3 font-semibold transition-colors duration-200 hover:border-[#80c813] hover:bg-[#80c813] hover:text-white focus-visible:border-[#80c813] focus-visible:bg-[#80c813] focus-visible:text-white focus-visible:outline-none ${item === "Home" ? "border-blue-100 bg-[#eef5ff] text-[#1768ac]" : "border-slate-100 text-slate-700"}`}>
                <NavIcon item={item} />
                <span className="text-sm font-semibold leading-5">{copy.nav[index]}</span>
              </a>
            ))}
            <div className="mt-4 grid gap-2">
              {languageMenu(true)}
              <div className="grid grid-cols-2 gap-2">
                <Link href="/admin/login" onClick={() => setMenuOpen(false)} className="rounded-md border border-[#1768ac] py-2 text-center font-semibold text-[#1768ac]">{copy.login}</Link>
                <Link href="/register" onClick={() => setMenuOpen(false)} className="rounded-md bg-[#1768ac] py-2 text-center font-semibold text-white">{copy.openAccount}</Link>
              </div>
            </div>
          </nav>
        )}
      </header>

      <main>
        <section id="tutorial" className="relative isolate min-h-[380px] overflow-hidden bg-[#10243b] sm:min-h-[420px]">
          <div
            key={heroImageIndex}
            className="hero-photo-zoom absolute inset-0 z-0 bg-cover bg-center"
            style={{
              backgroundImage: `url('${heroImages[heroImageIndex]}')`,
            }}
          />
          <div className="absolute inset-0 z-10 bg-gradient-to-r from-[#0b1c32]/90 via-[#0b1c32]/65 to-[#0b1c32]/25" />
          <div className="relative z-20 mx-auto flex min-h-[380px] max-w-[1440px] items-center justify-center px-4 py-10 text-center sm:min-h-[420px] sm:px-6 sm:py-12">
            <div className="w-full max-w-3xl">
              <h1 className="mx-auto max-w-2xl text-[34px] font-bold leading-[1.13] tracking-tight text-white sm:text-5xl md:text-[56px]">
                {copy.heroTitle}
                <span className="block text-[#8bc8ff]">{copy.heroSubtitle}</span>
              </h1>
              <p className="mx-auto mt-5 max-w-xl text-sm leading-7 text-white/85 sm:text-base">
                {copy.heroDescription}
              </p>
              <form
                className="mx-auto mt-8 flex max-w-[720px] items-center gap-2 rounded-full border border-white/35 bg-white/15 p-1.5 shadow-xl backdrop-blur-md"
                onSubmit={(event) => {
                  event.preventDefault();
                  setAppliedSearch(searchText.trim());
                }}
              >
                <input
                  type="search"
                  value={searchText}
                  onChange={(event) => setSearchText(event.target.value)}
                  placeholder={copy.searchPlaceholder}
                  aria-label={copy.searchPlaceholder}
                  className="min-w-0 flex-1 bg-transparent px-4 py-3 text-left text-sm text-white outline-none placeholder:text-white/75 sm:px-5 sm:text-base"
                />
                <button type="submit" className="inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full bg-[#e95c0c] px-5 font-bold text-white transition hover:bg-[#d34f07] sm:px-7">
                  <SearchIcon />
                  {copy.search}
                </button>
              </form>
              <div className="mt-5 flex flex-wrap justify-center gap-3">
                {badgeOrder.map((badgeName) => badgeItems[badgeName])}
              </div>
            </div>
          </div>
        </section>

        <section className="relative z-20 -mt-7 px-4 sm:-mt-9 sm:px-6">
          <div className="mx-auto max-w-[1440px] rounded-xl border border-slate-100 bg-white p-4 shadow-[0_12px_35px_rgba(20,60,100,0.12)]">
            <div className="grid gap-3 md:grid-cols-[1fr_1fr_1.3fr_1fr_1fr_auto]">
              <label className="border-b border-slate-200 pb-2 md:border-b-0 md:border-r md:pb-0 md:pr-3">
                <span className="mb-1 block text-xs font-bold text-slate-500">{copy.category}</span>
                <select className="w-full border-0 bg-transparent outline-none"><option>{copy.house}</option><option>{copy.land}</option><option>{copy.car}</option><option>{copy.other}</option></select>
              </label>
              <label className="border-b border-slate-200 pb-2 md:border-b-0 md:border-r md:pb-0 md:pr-3">
                <span className="mb-1 block text-xs font-bold text-slate-500">{copy.name}</span>
                <input className="w-full border-0 outline-none placeholder:text-slate-400" placeholder={copy.searchName} />
              </label>
              <label className="border-b border-slate-200 pb-2 md:border-b-0 md:border-r md:pb-0 md:pr-3">
                <span className="mb-1 block text-xs font-bold text-slate-500">{copy.location}</span>
                <input className="w-full border-0 outline-none placeholder:text-slate-400" placeholder={copy.district} />
              </label>
              <label className="border-b border-slate-200 pb-2 md:border-b-0 md:border-r md:pb-0 md:pr-3">
                <span className="mb-1 block text-xs font-bold text-slate-500">{copy.listingType}</span>
                <select className="w-full border-0 bg-transparent outline-none"><option>{copy.nav[3]}</option><option>{copy.nav[4]}</option></select>
              </label>
              <label className="cursor-pointer border-b border-slate-200 pb-2 md:border-b-0 md:border-r md:pb-0 md:pr-3">
                <span className="mb-1 block text-xs font-bold text-slate-500">{copy.photo}</span>
                <span className="block text-slate-400">{copy.uploadImage}</span>
                <input type="file" accept="image/*" className="hidden" />
              </label>
              <button className="flex min-h-11 items-center justify-center gap-2 rounded-md bg-[#1768ac] px-5 font-semibold text-white hover:bg-[#12598f]"><SearchIcon /><span className="md:hidden lg:inline">{copy.search}</span></button>
            </div>
          </div>
        </section>

        <section id="home" className="mx-auto max-w-[1440px] scroll-mt-24 px-4 py-14 sm:px-6 sm:py-16">
          <span id="updates" className="scroll-mt-24" />
          <div className="mb-7 flex items-end justify-between">
            <div><p className="mb-1 text-xs font-bold uppercase tracking-[0.16em] text-[#1768ac]">{copy.featured}</p><h2 className="text-2xl font-bold text-[#17253a] sm:text-3xl">{appliedSearch ? `${copy.resultsFor} "${appliedSearch}"` : copy.latestListings}</h2></div>
            <Link className="hidden text-sm font-bold text-[#1768ac] transition hover:text-[#073b70] sm:block" href="#browse-properties">{copy.viewAll} →</Link>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredListings.slice(0, twoRowProductCount).map((listing) => renderListingCard(listing, "new"))}
          </div>
          {!listingsLoading && !listingsError && filteredListings.length === 0 ? (
            <p className="rounded-xl border border-slate-100 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
              {copy.noListings}
            </p>
          ) : null}
          {!agentsLoading && agents.length > 0 ? (
            <section aria-labelledby="agents-heading" className="mt-14 border-t border-slate-200 pt-8">
              <div className="mb-5 flex items-center justify-between gap-4">
                <h2 className="flex items-center gap-2.5 text-xl font-extrabold text-[#17253a] sm:text-2xl" id="agents-heading">
                  <svg aria-hidden="true" className="size-5 shrink-0 text-[#a8d534]" fill="currentColor" viewBox="0 0 20 20">
                    <path d="M3 2.5h14A1.5 1.5 0 0 1 18.5 4v12a1.5 1.5 0 0 1-1.5 1.5H3A1.5 1.5 0 0 1 1.5 16V4A1.5 1.5 0 0 1 3 2.5Zm7 2.2a2.1 2.1 0 1 0 0 4.2 2.1 2.1 0 0 0 0-4.2ZM5 14.8h10c-.2-2.2-2.1-3.5-5-3.5s-4.8 1.3-5 3.5Z" />
                  </svg>
                  {copy.ourAgents}
                </h2>
                <Link
                  className="shrink-0 text-xs font-bold text-[#1768ac] transition hover:text-[#073b70] sm:text-sm"
                  href="/agents"
                >
                  {copy.seeAll} <span aria-hidden="true">→</span>
                </Link>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-6">
                {agents.map((agent) => (
                  <AgentCard
                    agent={agent}
                    key={agent.id}
                    labels={{
                      verified: copy.verifiedAgent,
                      viewProfile: copy.viewProfile,
                      propertySingular: copy.propertySingular,
                      propertiesPlural: copy.propertiesPlural,
                    }}
                  />
                ))}
              </div>
            </section>
          ) : agentsError ? (
            <p className="mt-12 rounded-xl border border-red-200 bg-red-50 px-4 py-6 text-center text-sm text-red-700">{copy.agentsLoadError}</p>
          ) : null}
          <section aria-labelledby="browse-properties-heading" className="mt-14 border-t border-slate-200 pt-8" id="browse-properties">
            <div className="mb-5 flex items-center justify-between gap-4">
              <h2 className="flex items-center gap-2.5 text-xl font-extrabold text-[#17253a] sm:text-2xl" id="browse-properties-heading">
                <svg aria-hidden="true" className="size-5 shrink-0 text-[#a8d534]" fill="currentColor" viewBox="0 0 20 20">
                  <path d="M3 2h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V3a1 1 0 0 1 1-1Zm2 3v10h2V5H5Zm4 4v6h2V9H9Zm4-3v9h2V6h-2Z" />
                </svg>
                {copy.browseProperties}
              </h2>
              <span className="shrink-0 text-xs text-slate-500 sm:text-sm">
                {new Intl.NumberFormat("en-RW").format(totalListingsCount)} {copy.listingsCount}
              </span>
            </div>
            {listingsError ? (
              <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{copy.listingsLoadError}</p>
            ) : null}
            {filteredListings.length ? (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {filteredListings.map((listing) => renderListingCard(listing, "available"))}
              </div>
            ) : !listingsLoading ? (
              <p className="rounded-xl border border-slate-200 bg-white px-5 py-10 text-center text-sm text-slate-600">{copy.noListings}</p>
            ) : null}
            {listings.length < totalListingsCount ? (
              <div className="mt-7 text-center">
                <button
                  className="min-h-11 rounded-md border border-[#1768ac] px-6 py-2.5 text-sm font-bold text-[#1768ac] transition hover:bg-[#1768ac] hover:text-white disabled:cursor-wait disabled:opacity-60"
                  disabled={loadingMoreListings}
                  onClick={() => void loadMoreListings()}
                  type="button"
                >
                  {loadingMoreListings ? copy.loadingMore : copy.loadMore}
                </button>
              </div>
            ) : null}
          </section>
        </section>
      </main>

      <section className="border-t border-slate-100 bg-[#8ba9ca] py-10 sm:py-12" aria-labelledby="partners-heading">
        <div className="mx-auto max-w-[1440px] px-4 sm:px-6">
          <h2 id="partners-heading" className="mb-6 text-center text-xl font-bold text-[#17253a] sm:text-2xl">{copy.partners}</h2>
          <div className="overflow-hidden">
            <div className="partner-marquee-track flex w-max hover:[animation-play-state:paused]">
              {[false, true].map((isDuplicate) => (
                <div key={isDuplicate ? "duplicate" : "original"} className="flex shrink-0 gap-4 pr-4" aria-hidden={isDuplicate || undefined}>
                  {partnerLogos.map((partner) => (
                    <div key={`${partner.name}-${isDuplicate ? "duplicate" : "original"}`} className="flex h-32 w-[180px] shrink-0 flex-col justify-between rounded-xl border border-slate-100 bg-white p-3 shadow-sm transition-shadow hover:shadow-md sm:w-[200px]">
                      <div className="flex h-16 items-center justify-center">
                        <Image
                          src={partner.src}
                          alt={isDuplicate ? "" : partner.name}
                          width={260}
                          height={180}
                          className="h-full w-full object-contain"
                        />
                      </div>
                      <p className="truncate text-sm font-bold text-[#1768ac]">{partner.name}</p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      <footer className="bg-[#123a66] text-white">
        <div className="mx-auto grid max-w-[1440px] gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1.5fr_1fr_1fr]">
          <div id="about-us"><Image src="/ils-rwanda-logo.png" alt="Rwanda House Land" width={1152} height={768} className="mb-4 h-auto w-[145px] rounded bg-white" /><p className="max-w-sm text-sm leading-6 text-blue-100">{copy.footerDescription}</p></div>
          <div><h3 className="mb-3 font-bold">{copy.quickLinks}</h3><div className="grid grid-cols-2 gap-2 text-sm text-blue-100">{[0, 1, 2, 3, 4, 7].map((index) => <a key={navItems[index]} href={`#${navItems[index].toLowerCase().replace(" ", "-")}`}>{copy.nav[index]}</a>)}</div></div>
          <div id="contact"><h3 className="mb-3 font-bold">{copy.contact}</h3><p className="text-sm text-blue-100">0793360920</p><p className="mt-2 text-sm text-blue-100">ilphotechltd@gmail.com</p><p className="mt-4 text-xs text-blue-200">{copy.terms} · {copy.privacy}</p></div>
        </div>
        <div className="border-t border-white/10 py-4 text-xs text-blue-200">
          <div className="mx-auto flex max-w-[1440px] flex-col gap-1 px-4 text-left sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p>{copy.madeBy}</p>
            <p>© 2026 ILS. {copy.copyright}</p>
          </div>
        </div>
      </footer>
      <InstallPrompt
        label={copy.installApp}
        helpTitle={copy.installHelpTitle}
        iosHelp={copy.iosInstallHelp}
        browserHelp={copy.browserInstallHelp}
        closeLabel={copy.close}
      />
    </div>
  );
}
