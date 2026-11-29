"use client";

import { prepareUpload } from "@/lib/image-upload";
import React, { createContext, useCallback, useContext, useRef, useState, useEffect } from "react";

export interface PropertyPhoto {
  url: string;
  file?: File;
  isUploaded: boolean;
}

export interface PropertyListingData {
  draftId?: string;

  // Step 1: Address
  street?: string;
  exteriorNumber?: string;
  interiorNumber?: string;
  colonia?: string;
  municipality?: string;
  state?: string;
  postalCode?: string;

  // Step 2: Basics
  type?: string;
  status?: string;
  price?: number;
  bedrooms?: number;
  bathrooms?: number;
  area?: number;

  // Step 3: Details
  description?: string;
  yearBuilt?: number;
  parkingSpaces?: number;
  floors?: number;
  amenities?: string[];

  // Step 4: Photos
  photos?: PropertyPhoto[];
  mainPhotoIndex?: number;

  // Step 5: Contact
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
  preferredContact?: string;
  availableShowingTimes?: string;

  // Seller info
  sellerType?: string;
}

interface PropertyListingContextType {
  isEditing: boolean;
  data: PropertyListingData;
  updateData: (newData: Partial<PropertyListingData>) => void;
  currentStep: number;
  setCurrentStep: (step: number) => void;
  saveDraft: () => void;
  loadDraft: () => void;
  clearDraft: () => void;
  publishListing: () => Promise<{ id: string; slug: string }>;
  isPublishing: boolean;
  uploadPhoto: (file: File) => Promise<PropertyPhoto>;
}

const PropertyListingContext = createContext<PropertyListingContextType | undefined>(undefined);

const STORAGE_KEY = "property_listing_draft";

export function PropertyListingProvider({ children, listingId, initialData }: {
  children: React.ReactNode;
  listingId?: string;
  initialData?: PropertyListingData;
}) {
  const [data, setData] = useState<PropertyListingData>(initialData ?? {});
  const [currentStep, setCurrentStep] = useState(1);
  const [isPublishing, setIsPublishing] = useState(false);
  const publishing = useRef(false);

  // Load draft from localStorage on mount
  useEffect(() => {
    loadDraft();
  }, []);

  const updateData = (newData: Partial<PropertyListingData>) => {
    setData((prev) => ({ ...prev, ...newData }));
  };

  const saveDraft = useCallback(() => {
    if (listingId) return;
    try {
      // Save to localStorage but exclude File objects (they can't be serialized)
      const dataToSave = {
        ...data,
        photos: data.photos?.map(p => ({ url: p.url, isUploaded: p.isUploaded }))
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ data: dataToSave, currentStep }));
    } catch (error) {
      console.error("Failed to save draft:", error);
    }
  }, [data, currentStep, listingId]);

  useEffect(() => {
    if (Object.keys(data).length > 0) saveDraft();
  }, [data, saveDraft]);

  const loadDraft = () => {
    if (listingId) return;
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setData(parsed.data || {});
        setCurrentStep(parsed.currentStep || 1);
      }
    } catch (error) {
      console.error("Failed to load draft:", error);
    }
  };

  const clearDraft = () => {
    if (listingId) return;
    try {
      localStorage.removeItem(STORAGE_KEY);
      setData({});
      setCurrentStep(1);
    } catch (error) {
      console.error("Failed to clear draft:", error);
    }
  };

  const uploadPhoto = async (file: File): Promise<PropertyPhoto> => {
    const formData = new FormData();
    formData.append("file", await prepareUpload(file));

    const response = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });

    if (!response.ok) {
      throw new Error("No se pudo subir la imagen. Verifica su formato y vuelve a intentar.");
    }

    const result = await response.json();
    return {
      url: result.url,
      isUploaded: true,
    };
  };

  const publishListing = async (): Promise<{ id: string; slug: string }> => {
    if (publishing.current) throw new Error("La publicación está en curso.");
    publishing.current = true;
    setIsPublishing(true);

    try {
      const draftId = data.draftId ?? crypto.randomUUID();
      updateData({ draftId });
      const uploadedPhotos: string[] = [];
      for (const photo of data.photos || []) {
        if (photo.isUploaded) {
          uploadedPhotos.push(photo.url);
          continue;
        }
        let file = photo.file;
        if (!file && photo.url.startsWith("data:image/")) {
          const blob = await (await fetch(photo.url)).blob();
          file = new File([blob], "foto." + blob.type.split("/")[1], { type: blob.type });
        }
        if (!file) throw new Error("Vuelve a seleccionar la foto antes de publicar.");
        const uploaded = await uploadPhoto(file);
        uploadedPhotos.push(uploaded.url);
      }

      // Generate title from property details
      const title = generateTitle();

      // Prepare property data for API
      const propertyData = {
        draftId,
        images: uploadedPhotos,
        contactName: data.contactName,
        contactEmail: data.contactEmail,
        contactPhone: data.contactPhone,
        preferredContact: data.preferredContact,
        availableShowingTimes: data.availableShowingTimes,
        title,
        description: data.description || "",
        type: data.type,
        status: data.status,
        price: data.price,
        bedrooms: data.bedrooms || null,
        bathrooms: data.bathrooms || null,
        parkingSpaces: data.parkingSpaces || null,
        areaTotal: data.area || null,
        yearBuilt: data.yearBuilt || null,
        street: data.street,
        exteriorNumber: data.exteriorNumber || null,
        interiorNumber: data.interiorNumber || null,
        colonia: data.colonia,
        municipality: data.municipality,
        state: data.state,
        postalCode: data.postalCode,
        amenities: data.amenities ?? [],
        mainImageUrl: uploadedPhotos.length > 0
          ? uploadedPhotos[data.mainPhotoIndex || 0]
          : null,
        sellerType: data.sellerType,
      };

      // Create property via API
      const response = await fetch(listingId ? "/api/properties/" + listingId : "/api/properties", {
        method: listingId ? "PATCH" : "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(propertyData),
      });

      if (response.status === 401) throw new Error("Debes iniciar sesión para publicar.");
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || "Error al publicar la propiedad");
      }

      const property = await response.json();

      // Clear draft after successful publish
      clearDraft();

      return { id: property.id, slug: property.slug };
    } finally {
      publishing.current = false;
      setIsPublishing(false);
    }
  };

  const generateTitle = (): string => {
    const typeLabels: Record<string, string> = {
      CASA: "Casa",
      DEPARTAMENTO: "Departamento",
      TERRENO: "Terreno",
      LOCAL_COMERCIAL: "Local Comercial",
      OFICINA: "Oficina",
      BODEGA: "Bodega",
      RANCHO: "Rancho",
    };

    const typeName = typeLabels[data.type || "CASA"] || "Propiedad";
    const statusText = data.status === "RENTA" ? "en Renta" : "en Venta";
    const location = data.colonia || data.municipality || data.state || "";

    return `${typeName} ${statusText}${location ? ` en ${location}` : ""}`;
  };

  return (
    <PropertyListingContext.Provider
      value={{
        isEditing: Boolean(listingId),
        data,
        updateData,
        currentStep,
        setCurrentStep,
        saveDraft,
        loadDraft,
        clearDraft,
        publishListing,
        isPublishing,
        uploadPhoto,
      }}
    >
      {children}
    </PropertyListingContext.Provider>
  );
}

export function usePropertyListing() {
  const context = useContext(PropertyListingContext);
  if (!context) {
    throw new Error("usePropertyListing must be used within PropertyListingProvider");
  }
  return context;
}
