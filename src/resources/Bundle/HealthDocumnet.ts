import { ResourceMaster } from "../../Interfaces";
import ResourceMain from "../ResourceMai";
import { IDENTTIFIER, resourceType } from "../../config";
import GcpFhirCrud from "../../classess/gcp";
import { BundelMain } from ".";
import { MedicationRequest } from "../MedicationRequest";
import { Condition } from "../Condition";

export class HealthDocumentBundle extends BundelMain implements ResourceMaster {
 async toHtml():Promise<string> {
    throw new Error("Method not implemented.");
  }

  async getFHIR(options: {
    id?: string;
    identifier?: IDENTTIFIER;
    composition: any;
    pdfData: string;
  }) {
    if (options.identifier) {
      let ret: IDENTTIFIER = {
        system: "http://www.nicehms.com",
        value: options.identifier.value,
      };
    }

    const bundlemain = await new BundelMain(
      this.gcpCredetials,
      this.gcpPath
    ).getentries(options.composition, options.pdfData);

    this.entry = bundlemain.entry;

    const sectionEntries = options.composition.section;

    await this.getAllSectionAndAllEntries(0, sectionEntries);
    const body = {
      resourceType: "Bundle",
      id: options.id,
      meta: {
        versionId: "1",
        lastUpdated: new Date().toISOString(),
      },
      identifier: {
        system: "https://www.nicehms.com/bundle",
        value: options.id,
      },
      type: "document",
      timestamp: options.composition.date,
      entry: this.entry,
    };

    return body;
  }

  // An uploaded PDF is stored already rendered, as a section-referenced
  // DocumentReference, so there is nothing to composite: the image path builds a
  // PDF out of Media, this one must push the stored bytes unchanged. Anything else
  // (images, or no section document) falls back to the shared behaviour.
  async getpdf(options: {
    html: string;
    qrCode: string;
    compositionRes?: any;
    singleImagePerPage?: boolean;
  }): Promise<string> {
    return (
      (await this.sectionDocumentReferencePdf(options.compositionRes)) ??
      super.getpdf(options)
    );
  }

  private sectionDocumentReferencePdf = async (
    compositionRes?: any
  ): Promise<string | undefined> => {
    const sectionEntry = compositionRes?.section?.[0]?.entry?.find(
      (el: any) =>
        el?.type === "DocumentReference" ||
        `${el?.reference}`.startsWith("DocumentReference/")
    );
    if (!sectionEntry?.reference) {
      return undefined;
    }

    const reference = this.getFromMultResource({
      reference: sectionEntry.reference,
    });
    // bound the read so a stalled store lookup rejects here instead of burning
    // the caller's whole bundle timeout with no diagnostic.
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(
        () =>
          reject(
            new Error(
              `DocumentReference ${reference.id} FHIR read timeout 15000ms`
            )
          ),
        15000
      );
    });
    let documentReference: any;
    try {
      documentReference = await Promise.race([
        new GcpFhirCrud(this.gcpCredetials, this.gcpPath)
          .getFhirResource(reference.id, "DocumentReference")
          .then((res) => res.data),
        timeout,
      ]);
    } finally {
      if (timer !== undefined) clearTimeout(timer);
    }

    const attachment = documentReference?.content?.[0]?.attachment;
    if (attachment?.contentType !== "application/pdf") {
      return undefined;
    }
    return attachment.data;
  };

  convertFhirToObject(options: any) {
    throw new Error("Method not implemented.");
  }
  statusArray?: Function | undefined;
}







export interface COMPOSITOIN_RESOURCE {
  resourceType: string
  id: string
  meta: Meta
  identifier: Identifier
  type: string
  timestamp: string
  entry: Entry[]
}

 interface Meta {
  lastUpdated: string
}

 interface Identifier {
  system: string
  value: string
}

 interface Entry {
  fullUrl: string
  resource: Resource
}

interface Resource {
  author: Author[]
  custodian: Custodian
  date: string
  encounter: Encounter
  id: string
  identifier: Identifier2
  resourceType: string
  section: Section[]
  status: string
  subject: Subject
  title: string
  type: Type
}

interface Author {
  display: string
  reference: string
}

interface Custodian {
  reference: string
}

interface Encounter {
  reference: string
}

interface Identifier2 {
  system: string
  value: string
}

interface Section {
  code: Code
  entry: Entry2[]
  title: string
}

interface Code {
  coding: Coding[]
}

interface Coding {
  code: string
  display: string
  system: string
}

interface Entry2 {
  reference: string
  type: string
}

interface Subject {
  reference: string
}

interface Type {
  coding: Coding2[]
  text: string
}

interface Coding2 {
  code: string
  display: string
  system: string
}
