import Papa from 'papaparse';
import { TmdbCsvRow } from '../types';

export const parseCsv = (file: File): Promise<TmdbCsvRow[]> => {
  return new Promise((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete: (results) => {
        if (results.errors.length > 0) {
          console.warn("CSV Warnings:", results.errors);
        }
        // Basic validation to check for required columns
        const firstRow = results.data[0] as any;
        if (!firstRow || !firstRow['Name'] || !firstRow['Your Rating'] || !firstRow['Date Rated']) {
          reject(new Error("Invalid CSV format. Please export your ratings from TMDb."));
          return;
        }
        resolve(results.data as TmdbCsvRow[]);
      },
      error: (error: Error) => {
        reject(error);
      }
    });
  });
};