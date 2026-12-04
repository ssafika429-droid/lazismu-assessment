import { useEffect, useState } from "react";
import {
  assessmentTypeService,
  questionBankService,
} from "../services/api";
import { getAssessmentTypeCode } from "../services/assessmentContract";

export default function usePublishedQuestionBank(assessmentType) {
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
    let active = true;

    const load = async () => {
      try {
        const response = await assessmentTypeService.list();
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
              status: error.response?.status === 404 ? "missing" : "error",
            });
          }
        }
      } catch {
        if (active) {
          setResult({
            typeCode: assessmentTypeCode,
            configuration: null,
            assessmentTypeId: null,
            assessmentTypes: [],
            status: "error",
          });
        }
      }
    };

    void load();

    return () => {
      active = false;
    };
  }, [assessmentTypeCode, requestNumber]);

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
    reload: () => setRequestNumber((current) => current + 1),
  };
}
