package com.halaqa.halaqabackend.support;

import org.springframework.messaging.converter.ByteArrayMessageConverter;
import org.springframework.messaging.converter.CompositeMessageConverter;
import org.springframework.messaging.converter.JacksonJsonMessageConverter;
import org.springframework.messaging.simp.stomp.StompFrameHandler;
import org.springframework.messaging.simp.stomp.StompHeaders;
import org.springframework.messaging.simp.stomp.StompSession;
import org.springframework.messaging.simp.stomp.StompSessionHandlerAdapter;
import org.springframework.web.socket.WebSocketHttpHeaders;
import org.springframework.web.socket.client.standard.StandardWebSocketClient;
import org.springframework.web.socket.messaging.WebSocketStompClient;
import tools.jackson.databind.JsonNode;

import java.lang.reflect.Type;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;

// A real STOMP client against the test server. ERROR frames land in errors (their "message" header).
public final class StompTestClient implements AutoCloseable {

    public final BlockingQueue<String> errors = new LinkedBlockingQueue<>();
    private final CompletableFuture<StompSession> session;

    private StompTestClient(int port, String bearer) {
        WebSocketStompClient client = new WebSocketStompClient(new StandardWebSocketClient());
        client.setMessageConverter(new CompositeMessageConverter(
                List.of(new ByteArrayMessageConverter(), new JacksonJsonMessageConverter())));
        StompHeaders connect = new StompHeaders();
        if (bearer != null) {
            connect.add("Authorization", bearer);
        }
        session = client.connectAsync("ws://localhost:" + port + "/ws", new WebSocketHttpHeaders(), connect,
                new StompSessionHandlerAdapter() {
                    @Override
                    public Type getPayloadType(StompHeaders headers) {
                        return byte[].class;
                    }

                    @Override
                    public void handleFrame(StompHeaders headers, Object payload) {
                        errors.add(String.valueOf(headers.getFirst("message")));
                    }

                    @Override
                    public void handleTransportError(StompSession s, Throwable exception) {
                        errors.add("transport: " + exception.getMessage());
                    }
                });
    }

    public static StompTestClient connect(int port, String bearer) {
        return new StompTestClient(port, bearer);
    }

    public StompSession session() throws Exception {
        return session.get(5, TimeUnit.SECONDS);
    }

    public BlockingQueue<JsonNode> subscribe(String destination) throws Exception {
        BlockingQueue<JsonNode> frames = new LinkedBlockingQueue<>();
        session().subscribe(destination, new StompFrameHandler() {
            @Override
            public Type getPayloadType(StompHeaders headers) {
                return JsonNode.class;
            }

            @Override
            public void handleFrame(StompHeaders headers, Object payload) {
                frames.add((JsonNode) payload);
            }
        });
        // a SUBSCRIBE has no reply, and inbound frames run on a pool: give the broker a moment to register it
        Thread.sleep(200);
        return frames;
    }

    public void send(String destination, Object payload) throws Exception {
        session().send(destination, payload);
    }

    @Override
    public void close() {
        session.thenAccept(s -> {
            if (s.isConnected()) {
                s.disconnect();
            }
        });
    }
}
