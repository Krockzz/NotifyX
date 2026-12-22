import { Kafka } from "kafkajs";

const kafka = new Kafka({
    clientId: "naas-api",
    brokers: [process.env.KAFKA_BROKERS || "localhost:9092"]
});

export {
    kafka
}