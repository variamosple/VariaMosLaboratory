import axios from "axios";
import { Config } from "../Config";

// The session travels only in the httpOnly cookie of the admin
// (withCredentials): nothing of it is read from the browser storage.

export const ADMIN_CLIENT = axios.create({
  baseURL: Config.SERVICES.urlBackEndAdmin,
  timeout: 30000,
  withCredentials: true,
});

export const LABORATORY_CLIENT = axios.create({
  baseURL: Config.SERVICES.urlBackEndLaboratory,
  timeout: 30000,
  withCredentials: true,
});

export const PROJECTS_CLIENT = axios.create({
  baseURL: Config.SERVICES.urlBackEndProjectPersistence,
  timeout: 30000,
  withCredentials: true,
});

export const LANGUAGES_CLIENT = axios.create({
  baseURL: Config.SERVICES.urlBackEndLanguage,
  timeout: 30000,
  withCredentials: true,
});