import { useEffect, useState } from "react";
import {
  assessmentTypeService,
  questionBankService,
} from "../services/api";
import { getAssessmentTypeCode } from "../services/assessmentContract";

// Daftar jenis asesmen jarang berubah: simpan sebentar dan bagikan antar komponen agar
// berpindah halaman tidak mengulang request yang sama. Dimatikan saat test.
const TYPES_CACHE_MS = import.meta.env.MODE === "test" ? 0 : 60_000;
let typesCache = { at: 0, promise: null };

export function clearAssessmentTypesCache() {
  typesCache = { at: 0, promise: null };
}

function loadAssessmentTypes() {
  if (TYPES_CACHE_MS > 0 && typesCache.promise && Date.now() - typesCache.at < TYPES_CACHE_MS) {
    return typesCache.promise;
  }
  const promise = assessmentTypeService.list();
  if (TYPES_CACHE_MS > 0) {
    typesCache = { at: Date.now(), promise };
    promise.catch(() => {
      if (typesCache.promise === promise) clearAssessmentTypesCache();
    });
  }
  return promise;
}

// enabled=false: tidak ada request sama sekali (dipakai saat membuka asesmen yang sudah ada,
// yang memakai snapshot-nya sendiri dan tidak memerlukan formulir terbit).
export default function usePublishedQuestionBank(assessmentType, { enabled = true } = {}) {
  const assessmentTypeCode = getAssessmentTypeCode(assessmentType);
  const [result, setResult] = useState({
    typeCode: null,
    configuration: null,
    assessmentTypeId: null,
    assessmentTypes: [],
    status: "loading",
  });
  const [requestNumber, setRequestNumber] = useState(0);

  useEffect(() => {
    if (!enabled) return undefined;
    let active = true;

    const load = async () => {
      try {
        const response = await loadAssessmentTypes();
        const types = response.data?.data;
        if (!Array.isArray(types)) {
          throw new Error("Respons jenis asesmen tidak sesuai kontrak.");
        }

        const type = types.find((item) => item.code === assessmentTypeCode);
        if (!type) {
          if (active) {
            setResult({
              typeCode: assessmentTypeCode,
              configuration: null,
              assessmentTypeId: null,
              assessmentTypes: types,
              status: "unsupported",
            });
          }
          return;
        }

        const typeId = Number(type.id);
        if (!Number.isInteger(typeId) || typeId <= 0) {
          throw new Error("ID jenis asesmen dari server tidak valid.");
        }

        try {
          const configurationResponse =
            await questionBankService.getPublishedConfiguration(typeId);
          if (!active) return;

          const publishedConfiguration = configurationResponse.data?.data;
          if (
            !publishedConfiguration ||
            Number(publishedConfiguration.assessment_type_id) !== typeId ||
            publishedConfiguration.status !== "PUBLISHED"
          ) {
            throw new Error("Respons konfigurasi PUBLISHED tidak sesuai kontrak.");
          }

          setResult({
            typeCode: assessmentTypeCode,
            configuration: publishedConfiguration,
            assessmentTypeId: typeId,
            assessmentTypes: types,
            status: "ready",
          });
        } catch (error) {
          if (active) {
            setResult({
              typeCode: assessmentTypeCode,
              configuration: null,
              assessmentTypeId: typeId,
              assessmentTypes: types,
              status: error.response?.status === 404
                ? "missing"
                : error.response?.status === 403 || error.response?.status === 401
                  ? "forbidden"
                  : "error",
              httpStatus: error.response?.status ?? null,
            });
          }
        }
      } catch (error) {
        if (active) {
          setResult({
            typeCode: assessmentTypeCode,
            configuration: null,
            assessmentTypeId: null,
            assessmentTypes: [],
            status: error?.response?.status === 403 || error?.response?.status === 401 ? "forbidden" : "error",
            httpStatus: error?.response?.status ?? null,
          });
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [assessmentTypeCode, requestNumber, enabled]);

  if (!enabled) {
    return {
      configuration: null,
      status: "idle",
      assessmentTypeId: null,
      assessmentTypes: [],
      httpStatus: null,
      reload: () => {},
    };
  }

  return {
    configuration: result.typeCode === assessmentTypeCode
      ? result.configuration
      : null,
    status: result.typeCode === assessmentTypeCode ? result.status : "loading",
    assessmentTypeId: result.typeCode === assessmentTypeCode
      ? result.assessmentTypeId
      : null,
    assessmentTypes: result.typeCode === assessmentTypeCode
      ? result.assessmentTypes
      : [],
    httpStatus: result.typeCode === assessmentTypeCode ? result.httpStatus ?? null : null,
    reload: () => setRequestNumber((current) => current + 1),
  };
}
