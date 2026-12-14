import Sequelize from 'sequelize';
import { definirModelos } from './modelos.js';
export function abrirBase(config) {
  const db = new Sequelize({
    ...config,
    dialect: 'postgres',
    logging: false,
    dialectOptions: { connectionTimeoutMillis: 4000 },
    pool: { max: 5, min: 0, acquire: 6000 },
    define: { schema: 'arando', timestamps: false, freezeTableName: true },
  });
  return { db, modelos: definirModelos(db) };
}
