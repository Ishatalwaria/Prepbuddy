import mongoose from "mongoose";
import env from "./env.js";

mongoose.set("strictQuery", true);

export const connectDB = async (uri = env.MONGO_URL) => {
	if (!uri) throw new Error("MONGO_URL is not set");
	await mongoose.connect(uri, {
		maxPoolSize: env.MONGO_MAX_POOL_SIZE,
		serverSelectionTimeoutMS: 10000,
	});
	return mongoose.connection;
};

export const disconnectDB = () => mongoose.disconnect();

export const isDBConnected = () => mongoose.connection.readyState === 1;
